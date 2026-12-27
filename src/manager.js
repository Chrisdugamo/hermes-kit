const MANAGER_KEY = "claude";
const MANAGER_LABEL = "Claude";
const DUET_NAME = "Duet";
function isManagerName(name) {
  return (name ?? "").trim().toLowerCase() === "claude";
}
function isDuetName(name) {
  const key = (name ?? "").trim().toLowerCase();
  return key === "duet" || key === "claude duet";
}
function managerKeyed(name) {
  if (isManagerName(name)) return MANAGER_KEY;
  if (isDuetName(name)) return DUET_NAME;
  return name;
}
export {
  DUET_NAME,
  MANAGER_KEY,
  MANAGER_LABEL,
  isDuetName,
  isManagerName,
  managerKeyed
};
