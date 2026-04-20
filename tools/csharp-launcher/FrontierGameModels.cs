using System;

namespace FrontierGuildsLauncher
{
public sealed class FrontierCalendar
{
    public FrontierCalendar(int day, string season, string weather)
    {
        Day = day;
        Season = season;
        Weather = weather;
    }

    public int Day { get; private set; }

    public string Season { get; private set; }

    public string Weather { get; private set; }
}

public static class FrontierCalendarRules
{
    private static readonly string[] Seasons = { "Springtide", "Suncrest", "Harvestfall", "Frostwane" };
    private static readonly string[] Weather = { "Cerah", "Berangin", "Gerimis", "Hujan", "Kabut", "Terik", "Badai" };

    public static FrontierCalendar Build(int day, int seed)
    {
        var normalizedDay = Math.Max(day, 1);
        var season = Seasons[((normalizedDay - 1) / 7) % Seasons.Length];
        var weather = Weather[(normalizedDay * 3 + seed * 5) % Weather.Length];
        return new FrontierCalendar(normalizedDay, season, weather);
    }
}
}
