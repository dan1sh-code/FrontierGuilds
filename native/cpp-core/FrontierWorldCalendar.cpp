#include "FrontierWorldCalendar.hpp"

#include <array>

namespace frontier {

std::string SeasonForDay(int day) {
  static constexpr std::array<const char*, 4> seasons = {
      "Springtide",
      "Suncrest",
      "Harvestfall",
      "Frostwane",
  };

  const int seasonIndex = ((day - 1) / 7) % static_cast<int>(seasons.size());
  return seasons[seasonIndex];
}

std::string WeatherForDay(int day, int seed) {
  static constexpr std::array<const char*, 7> weather = {
      "Cerah",
      "Berangin",
      "Gerimis",
      "Hujan",
      "Kabut",
      "Terik",
      "Badai",
  };

  return weather[(day * 3 + seed * 5) % static_cast<int>(weather.size())];
}

}  // namespace frontier
