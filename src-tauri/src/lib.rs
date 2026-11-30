//! The desktop app: Keel's desktop shell and sync (crate `keel`) with Clavile's names.

/// Clavile's names for Keel: literal, as on users' devices and on the wire (never change them:
/// a typo loses a portable copy's data, or the discovery by and pairing with PCs on older builds)
pub const KEEL: keel::Config = keel::Config {
    desktop: keel::desktop::Config { portable_dir: "Clavile-data" },
    sync: keel::sync::Config {
        default_port: 47750,
        code_prefix: "CL1",
        channel_label: "clavile",
        service_type: "_clavile._tcp.local.",
        mdns_host_prefix: "clavile-",
        tls_name: "clavile",
        pair_hash_prefix: "clavile-pair-v2",
        thread_name: "clavile-sync",
    },
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // (Keel's builder registers the single instance, the dialog plugin, sync's state, the commands
    // and the window: don't add them again, and don't start from a builder of our own)
    keel::desktop::builder(&KEEL).run(tauri::generate_context!()).expect("error while running the Clavile desktop app");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keel_config_is_unchanged() {
        assert_eq!(KEEL, keel::known::CLAVILE);
    }
}
