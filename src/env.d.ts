/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Without these, pages use the server they came from. */
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_KEY?: string;
  /** Where phones open the controller page. Needed in the TV app. */
  readonly VITE_PHONE_URL?: string;
}
