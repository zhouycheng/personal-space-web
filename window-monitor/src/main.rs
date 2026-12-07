#[cfg(not(target_os = "macos"))]
compile_error!("window-monitor requires macOS");

mod config;
mod macos;
mod report;
mod service;

use std::env;
use std::io::{self, IsTerminal, Read};
use std::path::Path;
use std::process::{Command, ExitCode};
use std::thread;
use std::time::Duration;
use ureq::http::HeaderValue;

use config::Config;
use report::AppUpdates;
use service::Service;

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

const HELP: &str = "window-monitor

  run                            监听前台应用并上报
  start                          启动当前登录会话的后台监听
  pause                          暂停当前登录会话的后台监听
  status                         查看监听和登录自启状态
  autostart [on|off|status]       设置或查看登录自启
  config                         查看域名、发送间隔和应用别名
  config server <域名或地址>      设置上报地址
  config interval <毫秒>         设置最短发送间隔
  config token --stdin           从标准输入保存后台写入凭据
  alias set <应用名> <短名>        写入一条别名
  alias remove <应用名>           删除一条别名
  logs [--follow]                查看最近 30 条请求或持续跟踪
  --version                      查看版本

前台运行可从 WINDOW_MONITOR_TOKEN 读取写入凭据。后台服务使用已保存的凭据。修改配置后可用 pause、start 重新启动后台监听。";

fn run(home: &Path, background: bool) -> Result<()> {
    let instance = config::lock_file(&home.join("run.lock"))?;
    match instance.try_lock() {
        Ok(()) => (),
        Err(std::fs::TryLockError::WouldBlock) => return Err("监听程序已在运行".into()),
        Err(error) => return Err(error.into()),
    }

    let config = Config::load(home)?;
    config.validate()?;
    let token = if background {
        config::saved_token(home)?.ok_or("后台写入凭据未保存")?
    } else {
        config::runtime_token(home)?
    };
    let mut authorization = HeaderValue::from_str(&format!("Bearer {token}"))?;
    authorization.set_sensitive(true);

    let mut endpoint = config::server_url(&config.server)?;
    endpoint.set_path("/api/presence");
    let updates = AppUpdates::default();
    let sender = updates.clone();
    let interval = Duration::from_millis(config.interval_ms);
    let log = home.join("requests.log");
    thread::Builder::new()
        .name("app-reporter".into())
        .spawn(move || {
            report::send(sender, endpoint, authorization, interval, log);
        })?;

    println!("正在监听前台应用。使用 Ctrl+C 停止，使用 window-monitor logs 查看请求。");
    macos::listen(move |app| updates.set(config.published_name(app)));
    Err("macOS 应用监听已停止".into())
}

fn store_token() -> Result<()> {
    if io::stdin().is_terminal() {
        return Err("请通过管道传入写入凭据，避免在终端显示凭据".into());
    }
    let mut token = String::new();
    io::stdin().take(4097).read_to_string(&mut token)?;
    if token.len() > 4096 {
        return Err("写入凭据过长".into());
    }
    config::save_token(&config::home()?, &token)?;
    println!("写入凭据已保存。");
    Ok(())
}

fn logs(home: &Path, follow: bool) -> Result<()> {
    let file = home.join("requests.log");
    if !file.exists() && !follow {
        println!("还没有发送请求日志。");
        return Ok(());
    }
    let mut tail = Command::new("/usr/bin/tail");
    tail.args(["-n", "30"]);
    if follow {
        tail.arg("-F");
    }
    if !tail.arg(file).status()?.success() {
        return Err("请求日志读取失败".into());
    }
    Ok(())
}

fn command() -> Result<()> {
    let args: Vec<String> = env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args.as_slice() {
        [] | ["-h" | "--help" | "help"] => println!("{HELP}"),
        ["-V" | "--version"] => println!("window-monitor {}", env!("CARGO_PKG_VERSION")),
        ["run"] => run(&config::home()?, false)?,
        ["run", "--background"] => run(&config::home()?, true)?,
        ["start"] => Service::new(config::home()?)?.start()?,
        ["pause"] => Service::new(config::home()?)?.pause()?,
        ["status"] => Service::new(config::home()?)?.status()?,
        ["autostart"] | ["autostart", "status"] => Service::new(config::home()?)?.show_autostart(),
        ["autostart", value @ ("on" | "off")] => {
            Service::new(config::home()?)?.set_autostart(*value == "on")?;
        }
        ["config"] => {
            let config = Config::load(&config::home()?)?;
            config.validate()?;
            println!("{}", serde_json::to_string_pretty(&config)?);
        }
        ["config", "server", address] => {
            let origin = config::server_url(address)?.origin().ascii_serialization();
            Config::update(&config::home()?, |config| config.server = origin)?;
        }
        ["config", "interval", milliseconds] => {
            let interval = milliseconds.parse()?;
            Config::update(&config::home()?, |config| config.interval_ms = interval)?;
        }
        ["config", "token", "--stdin"] => store_token()?,
        ["alias", "set", app, alias] => Config::update(&config::home()?, |config| {
            config.aliases.insert((*app).into(), (*alias).into());
        })?,
        ["alias", "remove", app] => Config::update(&config::home()?, |config| {
            config.aliases.remove(*app);
        })?,
        ["logs"] => logs(&config::home()?, false)?,
        ["logs", "--follow"] => logs(&config::home()?, true)?,
        _ => return Err("命令无效。运行 window-monitor --help 查看用法".into()),
    }
    Ok(())
}

fn main() -> ExitCode {
    match command() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("window-monitor: {error}");
            ExitCode::FAILURE
        }
    }
}
