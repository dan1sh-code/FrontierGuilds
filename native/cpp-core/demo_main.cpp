#include "FrontierCombatCore.hpp"
#include "FrontierWorldCalendar.hpp"

#include <iostream>

int main() {
  frontier::CharacterStats player{
      frontier::Profession::Hunter,
      6,
      19,
      2,
      0,
  };

  frontier::EnemyStats enemy{
      "Stone Golem",
      9,
      true,
  };

  const auto basic = frontier::CalculateDamage(player, enemy, false);
  const auto skill = frontier::CalculateDamage(player, enemy, true);

  std::cout << "Frontier C++ Combat Demo\n";
  std::cout << "Basic damage: " << basic.finalDamage << "\n";
  std::cout << "Skill damage: " << skill.finalDamage << "\n";
  std::cout << "Crit chance: " << frontier::ProfessionCriticalChance(player.profession) << "\n";
  std::cout << "Season day 18: " << frontier::SeasonForDay(18) << "\n";
  std::cout << "Weather day 18: " << frontier::WeatherForDay(18, 4) << "\n";

  return 0;
}
