-- Travel mode now stores a place name instead of a key from the old city list (ADR 0039).
UPDATE "profiles" SET "travel_city" = CASE "travel_city"
  WHEN 'sydney' THEN 'Sydney'
  WHEN 'melbourne' THEN 'Melbourne'
  WHEN 'brisbane' THEN 'Brisbane'
  WHEN 'gold-coast' THEN 'Gold Coast'
  WHEN 'perth' THEN 'Perth'
  WHEN 'adelaide' THEN 'Adelaide'
  WHEN 'canberra' THEN 'Canberra'
  WHEN 'hobart' THEN 'Hobart'
  WHEN 'darwin' THEN 'Darwin'
  WHEN 'newcastle' THEN 'Newcastle'
  WHEN 'cairns' THEN 'Cairns'
  WHEN 'auckland' THEN 'Auckland'
  WHEN 'wellington' THEN 'Wellington'
  WHEN 'christchurch' THEN 'Christchurch'
  WHEN 'hamilton' THEN 'Hamilton'
  WHEN 'tauranga' THEN 'Tauranga'
  WHEN 'dunedin' THEN 'Dunedin'
  WHEN 'queenstown' THEN 'Queenstown'
  ELSE "travel_city"
END
WHERE "travel_city" IS NOT NULL;
