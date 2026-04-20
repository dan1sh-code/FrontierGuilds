#pragma once

#include <string>

namespace frontier {

enum class Profession {
  Farmer,
  Rancher,
  Hunter,
  Miner
};

struct CharacterStats {
  Profession profession;
  int level;
  int attack;
  int skillPower;
  int shield;
};

struct EnemyStats {
  std::string type;
  int baseDefense;
  bool boss;
};

struct DamageBreakdown {
  int basicDamage;
  int skillDamage;
  int finalDamage;
};

DamageBreakdown CalculateDamage(const CharacterStats& player, const EnemyStats& enemy, bool useSkill);
int CalculateShieldGain(const CharacterStats& player);
double ProfessionCriticalChance(Profession profession);

}  // namespace frontier
