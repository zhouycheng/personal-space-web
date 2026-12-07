use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::env;
use std::fs::{self, DirBuilder, File, OpenOptions};
use std::io::{self, Write};
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::process;
use url::{Host, Url};

use crate::Result;

#[derive(Deserialize, Serialize)]
#[serde(default)]
pub struct Config {
    pub server: String,
    pub interval_ms: u64,
    pub aliases: BTreeMap<String, String>,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            server: "http://127.0.0.1:4321".into(),
            interval_ms: 1_000,
            aliases: BTreeMap::new(),
        }
    }
}

impl Config {
    pub fn load(home: &Path) -> Result<Self> {
        match fs::read(home.join("config.json")) {
            Ok(data) => Ok(serde_json::from_slice(&data)?),
            Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(Self::default()),
            Err(err) => Err(err.into()),
        }
    }

    pub fn validate(&self) -> Result<()> {
        server_url(&self.server)?;
        if !(100..=20_000).contains(&self.interval_ms) {
            return Err("发送间隔必须在 100 到 20000 毫秒之间".into());
        }
        if self
            .aliases
            .iter()
            .any(|(app, alias)| !valid_app(app) || !valid_app(alias))
        {
            return Err("应用名和短名须为 1 到 512 字节的非空名称，并且不含控制字符".into());
        }
        Ok(())
    }

    pub fn update(home: &Path, change: impl FnOnce(&mut Self)) -> Result<()> {
        let lock = lock_file(&home.join("config.lock"))?;
        lock.lock()?;
        let mut config = Self::load(home)?;
        change(&mut config);
        config.validate()?;

        let mut json = serde_json::to_vec_pretty(&config)?;
        json.push(b'\n');
        write_private(&home.join("config.json"), &json)
    }

    pub fn published_name(&self, app: Option<String>) -> Option<String> {
        app.filter(|name| valid_app(name))
            .map(|name| self.aliases.get(&name).cloned().unwrap_or(name))
    }
}

pub fn home() -> Result<PathBuf> {
    let path = match env::var_os("WINDOW_MONITOR_HOME") {
        Some(value) => PathBuf::from(value),
        None => PathBuf::from(env::var_os("HOME").ok_or("找不到用户主目录")?)
            .join("Library/Application Support/WindowMonitor"),
    };
    DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(&path)?;
    Ok(path)
}

pub fn lock_file(path: &Path) -> io::Result<File> {
    OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .mode(0o600)
        .open(path)
}

pub fn write_private(path: &Path, contents: &[u8]) -> Result<()> {
    let temp = path.with_extension(format!("{}.tmp", process::id()));
    let mut file = OpenOptions::new()
        .create_new(true)
        .write(true)
        .mode(0o600)
        .open(&temp)?;
    let result = file.write_all(contents).and_then(|()| file.sync_all());
    drop(file);
    if let Err(error) = result.and_then(|()| fs::rename(&temp, path)) {
        let _ = fs::remove_file(temp);
        return Err(error.into());
    }
    Ok(())
}

fn validated_token(value: &str) -> Result<&str> {
    let token = value.trim();
    if token.is_empty() || token.len() > 4096 || !token.bytes().all(|byte| byte.is_ascii_graphic())
    {
        return Err("写入凭据必须为非空且不含空白的 ASCII 字符".into());
    }
    Ok(token)
}

pub fn save_token(home: &Path, value: &str) -> Result<()> {
    write_private(&home.join("token"), validated_token(value)?.as_bytes())
}

pub fn saved_token(home: &Path) -> Result<Option<String>> {
    match fs::read_to_string(home.join("token")) {
        Ok(value) => Ok(Some(validated_token(&value)?.to_owned())),
        Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(err) => Err(err.into()),
    }
}

pub fn runtime_token(home: &Path) -> Result<String> {
    if let Ok(value) = env::var("WINDOW_MONITOR_TOKEN") {
        return Ok(validated_token(&value)?.to_owned());
    }
    saved_token(home)?.ok_or_else(|| "请设置 WINDOW_MONITOR_TOKEN 或保存后台服务写入凭据".into())
}

pub fn server_url(address: &str) -> Result<Url> {
    let url = if address.contains("://") {
        Url::parse(address)?
    } else {
        Url::parse(&format!("https://{address}"))?
    };
    let loopback = match url.host() {
        Some(Host::Domain("localhost")) => true,
        Some(Host::Ipv4(addr)) => addr.is_loopback(),
        Some(Host::Ipv6(addr)) => addr.is_loopback(),
        _ => false,
    };
    let supported = url.scheme() == "https" || (url.scheme() == "http" && loopback);
    if !supported
        || !url.has_host()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.path() != "/"
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("填写站点域名或 HTTPS 地址。本机测试可用 HTTP 地址".into());
    }
    Ok(url)
}

fn valid_app(name: &str) -> bool {
    name.len() <= 512 && !name.trim().is_empty() && !name.chars().any(char::is_control)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_exact_display_names_and_preserves_unlisted_names() {
        let mut config = Config::default();
        config
            .aliases
            .insert("Google Chrome".into(), "Chrome".into());
        assert_eq!(
            config
                .published_name(Some("Google Chrome".into()))
                .as_deref(),
            Some("Chrome")
        );
        assert_eq!(
            config.published_name(Some("未知 编辑器".into())).as_deref(),
            Some("未知 编辑器")
        );
        assert_eq!(config.published_name(None), None);
    }

    #[test]
    fn accepts_origins_and_requires_https_away_from_loopback() {
        assert_eq!(
            server_url("example.com").unwrap().as_str(),
            "https://example.com/"
        );
        assert!(server_url("http://[::1]:4321").is_ok());
        assert!(server_url("http://example.com").is_err());
        assert!(server_url("https://example.com/path").is_err());
        assert!(server_url("https://user:secret@example.com").is_err());
    }

    #[test]
    fn token_input_allows_a_terminal_newline_without_forwarding_whitespace() {
        assert_eq!(validated_token("sample-key\n").unwrap(), "sample-key");
        assert!(validated_token("sample key").is_err());
        assert!(validated_token("\n").is_err());
    }
}
