using System;
using System.Collections.Generic;

namespace SafetyVerse.Mobile.Database
{
    /// <summary>
    /// Thin abstraction over native Android SQLite / sqlite-net-pcl so persistence
    /// logic can be unit-tested in-memory without Unity runtime dependencies.
    /// </summary>
    public interface ISqliteConnection : IDisposable
    {
        void Execute(string sql, params object[] args);
        T ExecuteScalar<T>(string sql, params object[] args);
        List<Dictionary<string, object>> Query(string sql, params object[] args);
        void RunInTransaction(Action action);
    }
}
