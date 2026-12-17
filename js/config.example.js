/* Settings for this deployment.
   - DEMO true  : the app runs on sample data in the browser (nothing is saved to a server). Good for a first look.
   - DEMO false : fill in SUPABASE_URL and SUPABASE_ANON_KEY (Supabase -> Project settings -> API).
   The anon key is meant to be public: the database rules (schema.sql) protect the data. */
window.APP_CONFIG = {
  DEMO: false,
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
  APP_URL: "",           // optional: public address of index.html, used for the personal links in the admin export
  SPEAKAP_URL: ""        // optional: address of your Speakap network; shown as a message button on the Energy Twin
};
