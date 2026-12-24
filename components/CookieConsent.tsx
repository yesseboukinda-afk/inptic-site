'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  COOKIE_PREFERENCES_EVENT,
  getBrowserCookieConsent,
  saveBrowserCookieConsent,
  type CookieConsent as CookieConsentValue,
} from '@/lib/cookie-consent';
import { cookieConsentCopy, type CookieConsentLanguage } from '@/lib/cookie-consent-copy';

export default function CookieConsent() {
  const { i18n } = useTranslation();
  const [consent, setConsent] = useState<CookieConsentValue | null>(null);
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveFeedback, setSaveFeedback] = useState('');

  const language = (i18n.resolvedLanguage?.split('-')[0] || 'fr') as CookieConsentLanguage;
  const copy = cookieConsentCopy[language] ?? cookieConsentCopy.fr;

  useEffect(() => {
    const storedConsent = getBrowserCookieConsent();
    setConsent(storedConsent);
    setAnalyticsEnabled(storedConsent?.analytics ?? false);
    document.documentElement.dataset.cookieConsent =
      storedConsent?.analytics ? 'analytics-enabled' : storedConsent ? 'analytics-disabled' : 'not-set';

    const openPreferences = () => {
      setAnalyticsEnabled(getBrowserCookieConsent()?.analytics ?? false);
      setSaveError('');
      setSaveFeedback('');
      setIsCustomizing(true);
    };
    window.addEventListener(COOKIE_PREFERENCES_EVENT, openPreferences);
    return () => window.removeEventListener(COOKIE_PREFERENCES_EVENT, openPreferences);
  }, []);

  useEffect(() => {
    if (!saveFeedback) return;
    const timeout = window.setTimeout(() => setSaveFeedback(''), 4000);
    return () => window.clearTimeout(timeout);
  }, [saveFeedback]);

  useEffect(() => {
    if (!isCustomizing) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && consent) {
        setSaveError('');
        setIsCustomizing(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [consent, isCustomizing]);

  const saveConsent = (nextConsent: CookieConsentValue) => {
    setSaveError('');
    setSaveFeedback('');
    if (!saveBrowserCookieConsent(nextConsent)) {
      setSaveError(copy.saveError);
      return;
    }

    setConsent(nextConsent);
    setAnalyticsEnabled(nextConsent.analytics);
    setIsCustomizing(false);
    setSaveFeedback(copy.saved);
  };

  const showPrompt = consent === null || isCustomizing;

  return (
    <>
      {showPrompt && (
        <aside
          className="cookie-consent-panel"
          aria-label={copy.title}
          role="dialog"
          aria-modal={isCustomizing && !consent ? 'true' : undefined}
          aria-live="polite"
        >
          <div className="cookie-consent-content">
            <div>
              <div className="cookie-consent-heading">
                <img src="/logoinptic.ico" alt="INPTIC" width={40} height={40} className="h-10 w-10 object-contain" />
                <div>
                  <h2>{isCustomizing ? copy.customizeTitle : copy.title}</h2>
                  <p>{isCustomizing ? copy.customizeDescription : copy.description}</p>
                </div>
              </div>
              <a href="/confidentialite">{copy.privacy}</a>
            </div>

            {isCustomizing && (
              <div className="cookie-consent-options">
                <label className="cookie-consent-option">
                  <input type="checkbox" checked disabled aria-label={copy.necessaryTitle} />
                  <span>
                    <strong>{copy.necessaryTitle}</strong>
                    <small>{copy.necessaryDescription}</small>
                  </span>
                  <span className="cookie-consent-always">{copy.alwaysActive}</span>
                </label>
                <label className="cookie-consent-option">
                  <input
                    type="checkbox"
                    checked={analyticsEnabled}
                    onChange={(event) => setAnalyticsEnabled(event.target.checked)}
                    role="switch"
                    aria-label={copy.analyticsTitle}
                  />
                  <span>
                    <strong>{copy.analyticsTitle}</strong>
                    <small>{copy.analyticsDescription}</small>
                  </span>
                  <span className={`cookie-consent-state ${analyticsEnabled ? 'is-active' : ''}`}>
                    {analyticsEnabled ? copy.on : copy.off}
                  </span>
                </label>
              </div>
            )}

            {saveError && <p className="cookie-consent-error" role="alert">{saveError}</p>}

            <div className="cookie-consent-actions">
              {isCustomizing ? (
                <>
                  {consent && (
                    <button
                      type="button"
                      className="cookie-consent-secondary"
                      onClick={() => {
                        setAnalyticsEnabled(consent.analytics);
                        setSaveError('');
                        setIsCustomizing(false);
                      }}
                    >
                      {copy.cancel}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => saveConsent({ version: 1, analytics: analyticsEnabled })}
                  >
                    {copy.saveChoices}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => setIsCustomizing(true)}>
                    {copy.customize}
                  </button>
                  <button type="button" onClick={() => saveConsent({ version: 1, analytics: false })}>
                    {copy.rejectOptional}
                  </button>
                  <button type="button" onClick={() => saveConsent({ version: 1, analytics: true })}>
                    {copy.acceptAll}
                  </button>
                </>
              )}
            </div>
          </div>
        </aside>
      )}
      {saveFeedback && (
        <div className="cookie-consent-feedback" role="status" aria-live="polite">
          {saveFeedback}
        </div>
      )}
    </>
  );
}
