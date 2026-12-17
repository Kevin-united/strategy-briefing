/* Settings for this deployment. The publishable key is meant to be public: the database rules (schema.sql) protect the data. */
window.APP_CONFIG = {
  DEMO: false,
  SUPABASE_URL: "https://thtfyjcaicidrkwaqhaf.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_RBrcdWD5Gm2pJrfkCH_V-g_7Iod6Rp9",
  APP_URL: "https://strategy-briefing-united.netlify.app/index.html",
  VAPID_PUBLIC_KEY: "",  // public key for push notifications (from: npx web-push generate-vapid-keys). The private key goes only in Supabase secrets.
  SPEAKAP_URL: ""        // address of your Speakap network, e.g. "https://unitedconsulting.speakap.com" (opens when someone taps the Speakap button on their Energy Twin)
};
