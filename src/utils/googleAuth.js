const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let gsiLoadPromise = null;

/**
 * Lazily load Google Identity Services client library once.
 */
export const loadGoogleIdentityScript = () => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In works only in the browser.'));
  }

  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }

  gsiLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Could not open Google Sign-In. Please try again.')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error('Could not load Google Sign-In. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
};

/**
 * Open Google account chooser popup and return an OAuth2 access token.
 */
export const requestGoogleAccessToken = async () => {
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  if (!clientId) {
    throw new Error(
      'Google Sign-In is not set up yet. Add VITE_GOOGLE_CLIENT_ID in settings and redeploy.'
    );
  }

  await loadGoogleIdentityScript();

  if (!window.google?.accounts?.oauth2) {
    throw new Error('Google Sign-In failed to start. Please refresh and try again.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback: (response) => {
        settled = true;
        if (response?.error) {
          reject(new Error(response.error_description || 'Google Sign-In was cancelled or failed.'));
          return;
        }
        if (!response?.access_token) {
          reject(new Error('Google did not complete sign in. Please try again.'));
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        if (err?.type === 'popup_closed') {
          reject(new Error('Google Sign-In window was closed before finishing.'));
        } else if (err?.type === 'popup_failed_to_open') {
          reject(new Error('Google popup was blocked by your browser. Allow popups and try again.'));
        } else {
          reject(new Error('Could not open Google Sign-In. Please try again.'));
        }
      },
    });

    tokenClient.requestAccessToken({ prompt: 'select_account' });
  });
};
