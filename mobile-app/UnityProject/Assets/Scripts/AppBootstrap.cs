using System;
using UnityEngine;
using SafetyVerse.Mobile.Database;
using SafetyVerse.Mobile.Localization;

namespace SafetyVerse.Mobile.Core
{
    /// <summary>
    /// Application root coordinator. Restores persisted locale, worker profile,
    /// and training progress offline on cold start or device restart.
    /// </summary>
    public sealed class AppBootstrap : MonoBehaviour
    {
        [Header("Bundled Localization JSON Assets")]
        [SerializeField] private TextAsset enCatalogJson;
        [SerializeField] private TextAsset hiCatalogJson;
        [SerializeField] private TextAsset satCatalogJson;

        [Header("Bundled Offline SQLite Schema")]
        [SerializeField] private TextAsset sqliteSchemaSql;

        public LocalizationService Localization { get; private set; }
        public SqlitePersistenceService Persistence { get; private set; }

        public bool IsOnline => Application.internetReachability != NetworkReachability.NotReachable;
        public bool IsOnboardingComplete =>
            Persistence != null && Persistence.GetAppState("onboarding_complete") == "1";

        public event Action OnInitialized;

        public void InitializeWithConnection(ISqliteConnection connection)
        {
            Persistence = new SqlitePersistenceService(connection);
            if (sqliteSchemaSql != null && !string.IsNullOrEmpty(sqliteSchemaSql.text))
            {
                Persistence.InitializeSchema(sqliteSchemaSql.text);
            }
            Persistence.EnsureBundledModules();

            Localization = new LocalizationService();
            if (enCatalogJson != null) Localization.LoadFromJson("en", enCatalogJson.text);
            if (hiCatalogJson != null) Localization.LoadFromJson("hi", hiCatalogJson.text);
            if (satCatalogJson != null) Localization.LoadFromJson("sat", satCatalogJson.text);

            var savedLocale = Persistence.GetAppState("preferred_locale", "en");
            if (!string.IsNullOrEmpty(savedLocale))
            {
                Localization.SetLocale(savedLocale);
            }

            OnInitialized?.Invoke();
        }

        public void SwitchLanguage(string locale)
        {
            Localization?.SetLocale(locale);
            Persistence?.SetAppState("preferred_locale", locale);
        }
    }
}
