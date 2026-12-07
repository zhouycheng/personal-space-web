use std::env;
use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};
use std::thread;
use std::time::{Duration, Instant};

use crate::{Result, config};

const LABEL: &str = "com.personalspace.window-monitor";

pub struct Service {
    home: PathBuf,
    domain: String,
    target: String,
    login_plist: PathBuf,
}

impl Service {
    pub fn new(home: PathBuf) -> Result<Self> {
        let user = Command::new("/usr/bin/id").arg("-u").output()?;
        if !user.status.success() {
            return Err("无法识别当前 macOS 用户".into());
        }
        let uid = String::from_utf8(user.stdout)?.trim().parse::<u32>()?;
        let domain = format!("gui/{uid}");
        let target = format!("{domain}/{LABEL}");
        let login_plist = PathBuf::from(env::var_os("HOME").ok_or("找不到用户主目录")?)
            .join("Library/LaunchAgents")
            .join(format!("{LABEL}.plist"));
        Ok(Self {
            home: home.canonicalize()?,
            domain,
            target,
            login_plist,
        })
    }

    pub fn start(&self) -> Result<()> {
        let _guard = self.exclusive()?;
        let job = self.job()?;
        if job.as_deref().and_then(pid).is_some() {
            println!("后台监听已在运行。");
            return Ok(());
        }
        self.validate_config()?;
        if job.is_some() {
            apply_launchctl(&["kickstart", &self.target])?;
        } else {
            if self.listener_running()? {
                return Err("前台监听已在运行。先结束前台监听，再启动后台服务".into());
            }
            let plist = if self.login_plist.exists() {
                self.login_plist.clone()
            } else {
                self.home.join("manual.plist")
            };
            self.write_plist(&plist)?;
            apply_launchctl(&["enable", &self.target])?;
            apply_launchctl(&["bootstrap", &self.domain, path_text(&plist)?])?;
        }
        println!("后台监听已启动。");
        Ok(())
    }

    pub fn pause(&self) -> Result<()> {
        let _guard = self.exclusive()?;
        if self.job()?.is_some() {
            apply_launchctl(&["bootout", &self.target])?;
            let deadline = Instant::now() + Duration::from_secs(3);
            while self.listener_running()? {
                if Instant::now() >= deadline {
                    return Err("后台服务已卸载，监听进程正在退出".into());
                }
                thread::sleep(Duration::from_millis(50));
            }
        }
        println!("当前登录会话的后台监听已暂停。");
        Ok(())
    }

    pub fn status(&self) -> Result<()> {
        let job = self.job()?;
        if let Some(process) = job.as_deref().and_then(pid) {
            println!("监听状态：后台运行中（PID {process}）");
        } else if job.is_some() {
            println!("监听状态：后台服务已登记，进程正在等待启动");
        } else if self.listener_running()? {
            println!("监听状态：前台运行中");
        } else {
            println!("监听状态：未运行");
        }
        self.show_autostart();
        let config = config::Config::load(&self.home)?;
        println!(
            "上报地址：{}",
            config::server_url(&config.server)?
                .origin()
                .ascii_serialization()
        );
        let credentials = if config::saved_token(&self.home)?.is_some() {
            "已保存"
        } else {
            "未保存"
        };
        println!("后台写入凭据：{credentials}");
        Ok(())
    }

    pub fn show_autostart(&self) {
        let state = if self.login_plist.exists() {
            "已启用"
        } else {
            "已关闭"
        };
        println!("登录自启：{state}");
    }

    pub fn set_autostart(&self, enabled: bool) -> Result<()> {
        let _guard = self.exclusive()?;
        if enabled {
            self.validate_config()?;
            apply_launchctl(&["enable", &self.target])?;
            self.write_plist(&self.login_plist)?;
        } else {
            match fs::remove_file(&self.login_plist) {
                Ok(()) => (),
                Err(err) if err.kind() == io::ErrorKind::NotFound => (),
                Err(err) => return Err(err.into()),
            }
        }
        self.show_autostart();
        Ok(())
    }

    fn exclusive(&self) -> Result<File> {
        let lock = config::lock_file(&self.home.join("service.lock"))?;
        lock.lock()?;
        Ok(lock)
    }

    fn job(&self) -> Result<Option<String>> {
        let result = launchctl(&["print", &self.target])?;
        if result.status.success() {
            Ok(Some(String::from_utf8_lossy(&result.stdout).into_owned()))
        } else {
            let detail = String::from_utf8_lossy(&result.stderr);
            if detail.contains("Could not find service") {
                return Ok(None);
            }
            Err(format!("无法查询后台监听。{}", detail.trim()).into())
        }
    }

    fn listener_running(&self) -> Result<bool> {
        let lock = config::lock_file(&self.home.join("run.lock"))?;
        match lock.try_lock() {
            Ok(()) => Ok(false),
            Err(std::fs::TryLockError::WouldBlock) => Ok(true),
            Err(err) => Err(err.into()),
        }
    }

    fn validate_config(&self) -> Result<()> {
        config::Config::load(&self.home)?.validate()?;
        if config::saved_token(&self.home)?.is_none() {
            return Err("先用 window-monitor config token --stdin 保存后台写入凭据".into());
        }
        Ok(())
    }

    fn write_plist(&self, path: &Path) -> Result<()> {
        fs::create_dir_all(path.parent().ok_or("缺少 LaunchAgent 目录")?)?;
        let program = xml(path_text(&env::current_exe()?)?);
        let home = xml(path_text(&self.home)?);
        let log = xml(path_text(&self.home.join("service.log"))?);
        let contents = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>{LABEL}</string>
  <key>ProgramArguments</key><array><string>{program}</string><string>run</string><string>--background</string></array>
  <key>EnvironmentVariables</key><dict><key>WINDOW_MONITOR_HOME</key><string>{home}</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>StandardOutPath</key><string>{log}</string>
  <key>StandardErrorPath</key><string>{log}</string>
</dict></plist>
"#
        );
        config::write_private(path, contents.as_bytes())
    }
}

fn pid(job: &str) -> Option<u32> {
    job.lines()
        .find_map(|line| line.trim().strip_prefix("pid = ")?.parse().ok())
}

fn path_text(path: &Path) -> Result<&str> {
    path.to_str()
        .ok_or_else(|| "LaunchAgent 路径须为 UTF-8".into())
}

fn xml(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

fn launchctl(args: &[&str]) -> io::Result<Output> {
    Command::new("/bin/launchctl").args(args).output()
}

fn apply_launchctl(args: &[&str]) -> Result<()> {
    let result = launchctl(args)?;
    if result.status.success() {
        Ok(())
    } else {
        let detail = String::from_utf8_lossy(&result.stderr);
        Err(format!("launchctl {} 失败。{}", args[0], detail.trim()).into())
    }
}
