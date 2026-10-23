// Service-day and meal selection. Pure: callers pass the New York date and minutes after midnight.

function addDaysISO(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function serviceDate(nyISO, minutes) {
  return minutes < CONFIG.serviceDayRolloverMinutes ? addDaysISO(nyISO, -1) : nyISO;
}

// Minutes since the service day began; after-midnight hours count past 24:00.
function serviceMinutes_(minutes) {
  return minutes < CONFIG.serviceDayRolloverMinutes ? minutes + 1440 : minutes;
}

// The first listed meal that has not ended yet; after all meals end, the last one.
function pickMeal(mealNames, minutes) {
  if (!mealNames || !mealNames.length) return null;
  const t = serviceMinutes_(minutes);
  for (const name of mealNames) {
    const end = CONFIG.mealEnds[name];
    if (end === undefined || t < end) return name;
  }
  return mealNames[mealNames.length - 1];
}
