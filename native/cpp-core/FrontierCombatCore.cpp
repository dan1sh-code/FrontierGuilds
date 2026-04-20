#include "FrontierCombatCore.hpp"

#include <algorithm>

namespace frontier {

namespace {

int ProfessionSkillBonus(Profession profession) {
  switch (profession) {
    case Profession::Farmer:
      return 12;
    case Profession::Rancher:
      return 10;
    case Profession::Hunter:
      return 26;
    case Profession::Miner:
      return 18;
  }

  return 10;
}

int ProfessionDefensePenetration(Profession profession) {
  switch (profession) {
    case Profession::Hunter:
      return 4;
    case Profession::Miner:
      return 5;
    default:
      return 2;
  }
}

}  // namespace

DamageBreakdown CalculateDamage(const CharacterStats& player, const EnemyStats& enemy, bool useSkill) {
  const int levelBonus = std::max(1, player.level) * 2;
  const int penetration = ProfessionDefensePenetration(player.profession);
  const int mitigation = std::max(0, enemy.baseDefense - penetration);
  const int basicDamage = std::max(1, player.attack + levelBonus - mitigation);
  const int skillDamage = std::max(1, basicDamage + ProfessionSkillBonus(player.profession) + player.skillPower * 3);
  const int finalDamage = useSkill ? skillDamage : basicDamage;

  return DamageBreakdown{
      basicDamage,
      skillDamage,
      enemy.boss ? static_cast<int>(finalDamage * 0.92) : finalDamage,
  };
}

int CalculateShieldGain(const CharacterStats& player) {
  if (player.profession != Profession::Rancher) {
    return std::max(0, player.shield);
  }

  return 24 + player.level * 2 + player.skillPower * 3 + player.shield;
}

double ProfessionCriticalChance(Profession profession) {
  switch (profession) {
    case Profession::Hunter:
      return 0.18;
    case Profession::Miner:
      return 0.11;
    case Profession::Farmer:
      return 0.08;
    case Profession::Rancher:
      return 0.07;
  }

  return 0.05;
}

}  // namespace frontier
