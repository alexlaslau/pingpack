const ROLE_NOUNS = {
  guard: { one: "agent de pază", other: "agenți de pază", unit: "agent" },
  medic: { one: "medic", other: "medici", unit: "medic" },
  cleaning: { one: "agent de curățenie", other: "agenți de curățenie", unit: "agent" },
};
const PEOPLE = { one: "om", other: "oameni" };
const pluralRules = new Intl.PluralRules("ro");

function count(amount, { one, other }) {
  const form = pluralRules.select(amount);
  if (form === "one") return `${amount} ${one}`;
  if (form === "few") return `${amount} ${other}`;
  return `${amount} de ${other}`;
}

export function describeMove({ role, from, to, agents, crowd, assigned, peoplePerAgent }) {
  const nouns = ROLE_NOUNS[role];
  const current = assigned === 0
    ? `niciun ${nouns.one} la ${count(crowd, PEOPLE)}`
    : `1 ${nouns.unit} la ${count(Math.round(crowd / assigned), PEOPLE)}`;
  return `Mută ${count(agents.length, nouns)} de la ${from} la ${to}: ${current} față de norma 1 la ${peoplePerAgent}.`;
}
