using System;
using System.Collections.Generic;
using UnityEngine;

namespace SafetyVerse.Mobile.Localization
{
    [Serializable]
    public class LocalizationEntry
    {
        public string key;
        public string value;
    }

    [Serializable]
    public class LocalizationCatalog
    {
        public string locale;
        public string nativeName;
        public string translationStatus;
        public List<LocalizationEntry> entries = new List<LocalizationEntry>();
    }

    public sealed class LocalizationService
    {
        private readonly Dictionary<string, Dictionary<string, string>> _tables =
            new Dictionary<string, Dictionary<string, string>>(StringComparer.OrdinalIgnoreCase);

        private readonly Dictionary<string, string> _statusByLocale =
            new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        public string CurrentLocale { get; private set; } = "en";
        public event Action<string> OnLocaleChanged;

        public void LoadFromJson(string locale, string json)
        {
            var catalog = JsonUtility.FromJson<LocalizationCatalog>(json);
            if (catalog == null || string.IsNullOrEmpty(catalog.locale))
            {
                throw new ArgumentException($"Invalid localization JSON for locale '{locale}'.");
            }

            var map = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (var entry in catalog.entries)
            {
                if (!string.IsNullOrEmpty(entry.key))
                {
                    map[entry.key] = entry.value ?? string.Empty;
                }
            }

            _tables[catalog.locale] = map;
            _statusByLocale[catalog.locale] = catalog.translationStatus ?? "pending_review";
        }

        public void SetLocale(string locale)
        {
            if (!_tables.ContainsKey(locale))
            {
                throw new ArgumentException($"Locale '{locale}' has not been loaded.");
            }

            CurrentLocale = locale;
            OnLocaleChanged?.Invoke(CurrentLocale);
        }

        public string GetTranslationStatus(string locale)
        {
            return _statusByLocale.TryGetValue(locale, out var status) ? status : "pending_review";
        }

        public string Get(string key)
        {
            if (_tables.TryGetValue(CurrentLocale, out var currentMap) &&
                currentMap.TryGetValue(key, out var localized))
            {
                return localized;
            }

            if (_tables.TryGetValue("en", out var fallbackMap) &&
                fallbackMap.TryGetValue(key, out var english))
            {
                return english;
            }

            return $"[{key}]";
        }

        public string Format(string key, params object[] args)
        {
            var template = Get(key);
            return args == null || args.Length == 0 ? template : string.Format(template, args);
        }
    }
}
