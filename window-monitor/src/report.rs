use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::os::unix::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use ureq::http::HeaderValue;
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
use url::Url;

const HEARTBEAT: Duration = Duration::from_secs(20);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(4);
const LOG_LIMIT: u64 = 1024 * 1024;

#[derive(Clone, Default)]
pub struct AppUpdates(Arc<(Mutex<Option<Option<String>>>, Condvar)>);

impl AppUpdates {
    pub fn set(&self, app: Option<String>) {
        let (lock, changed) = &*self.0;
        let mut latest = lock.lock().unwrap();
        if latest.as_ref() != Some(&app) {
            *latest = Some(app);
            changed.notify_one();
        }
    }

    fn next(&self, schedule: &Schedule) -> Option<String> {
        let (lock, changed) = &*self.0;
        let mut latest = lock.lock().unwrap();
        loop {
            let Some(app) = latest.as_ref() else {
                latest = changed.wait(latest).unwrap();
                continue;
            };
            let wait = schedule
                .deadline(app)
                .saturating_duration_since(Instant::now());
            if wait.is_zero() {
                return app.clone();
            }
            latest = changed.wait_timeout(latest, wait).unwrap().0;
        }
    }
}

struct Schedule {
    interval: Duration,
    next_attempt: Instant,
    next_heartbeat: Instant,
    acknowledged: Option<Option<String>>,
    failures: u32,
}

impl Schedule {
    fn new(interval: Duration, now: Instant) -> Self {
        Self {
            interval,
            next_attempt: now,
            next_heartbeat: now,
            acknowledged: None,
            failures: 0,
        }
    }

    fn deadline(&self, app: &Option<String>) -> Instant {
        if self.failures != 0 || self.acknowledged.as_ref() != Some(app) {
            self.next_attempt
        } else {
            self.next_attempt.max(self.next_heartbeat)
        }
    }

    fn completed(&mut self, app: Option<String>, started: Instant, ended: Instant, ok: bool) {
        self.next_attempt = started + self.interval;
        if ok {
            self.acknowledged = Some(app);
            self.next_heartbeat = ended + HEARTBEAT;
            self.failures = 0;
        } else {
            let backoff = Duration::from_secs((1u64 << self.failures).min(20));
            self.failures = (self.failures + 1).min(5);
            self.next_attempt = self.next_attempt.max(ended + backoff);
        }
    }
}

#[derive(Serialize)]
struct Update<'a> {
    app: Option<&'a str>,
}

#[derive(Serialize)]
struct RequestLog<'a> {
    at_unix_ms: u128,
    host: &'a str,
    app: Option<&'a str>,
    status: Option<u16>,
    error: Option<&'static str>,
    elapsed_ms: u128,
}

fn log_request(path: &Path, entry: &RequestLog<'_>) -> crate::Result<()> {
    match fs::metadata(path) {
        Ok(file) if file.len() >= LOG_LIMIT => fs::rename(path, path.with_extension("log.1"))?,
        Ok(_) => (),
        Err(err) if err.kind() == io::ErrorKind::NotFound => (),
        Err(err) => return Err(err.into()),
    }
    let mut line = serde_json::to_vec(entry)?;
    line.push(b'\n');
    OpenOptions::new()
        .create(true)
        .append(true)
        .mode(0o600)
        .open(path)?
        .write_all(&line)?;
    Ok(())
}

pub fn send(
    updates: AppUpdates,
    endpoint: Url,
    authorization: HeaderValue,
    interval: Duration,
    log_path: PathBuf,
) {
    let tls = TlsConfig::builder()
        .provider(TlsProvider::NativeTls)
        .root_certs(RootCerts::PlatformVerifier)
        .build();
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .tls_config(tls)
        .timeout_global(Some(REQUEST_TIMEOUT))
        .max_redirects(0)
        .http_status_as_error(false)
        .build()
        .into();
    let host = endpoint.host_str().expect("validated endpoint has a host");
    let mut schedule = Schedule::new(interval, Instant::now());

    loop {
        let app = updates.next(&schedule);
        let started = Instant::now();
        let at = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default();
        let response = agent
            .put(endpoint.as_str())
            .header("Authorization", authorization.clone())
            .send_json(Update {
                app: app.as_deref(),
            });
        let ended = Instant::now();
        let (status, error) = match response {
            Ok(response) => {
                let status = response.status().as_u16();
                (
                    Some(status),
                    (status != 204).then_some("unexpected_http_status"),
                )
            }
            Err(ureq::Error::Timeout(_)) => (None, Some("timeout")),
            Err(_) => (None, Some("transport")),
        };
        let entry = RequestLog {
            at_unix_ms: at.as_millis(),
            host,
            app: app.as_deref(),
            status,
            error,
            elapsed_ms: ended.duration_since(started).as_millis(),
        };
        if let Err(problem) = log_request(&log_path, &entry) {
            eprintln!("无法写入请求日志：{problem}");
        }
        schedule.completed(app, started, ended, status == Some(204));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rate_limits_changes_and_idles_until_heartbeat() {
        let start = Instant::now();
        let second = Duration::from_secs(1);
        let mut schedule = Schedule::new(second, start);
        let first = Some("Figma".to_string());
        let latest = Some("Xcode".to_string());
        assert_eq!(schedule.deadline(&first), start);
        schedule.completed(first.clone(), start, start, true);
        assert_eq!(schedule.deadline(&latest), start + second);
        assert_eq!(schedule.deadline(&first), start + HEARTBEAT);

        let updates = AppUpdates::default();
        updates.set(first);
        updates.set(latest.clone());
        let ready = Schedule::new(second, start);
        assert_eq!(updates.next(&ready), latest);
    }

    #[test]
    fn retries_current_state_even_when_it_matches_the_last_acknowledgment() {
        let start = Instant::now();
        let second = Duration::from_secs(1);
        let mut schedule = Schedule::new(second, start);
        let first = Some("Figma".to_string());
        schedule.completed(first.clone(), start, start, true);
        schedule.completed(
            Some("Chrome".into()),
            start + second,
            start + second * 2,
            false,
        );
        assert_eq!(schedule.deadline(&first), start + second * 3);
    }
}
