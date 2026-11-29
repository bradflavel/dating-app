import { sql, type SQL } from "drizzle-orm";
import sharp from "sharp";
import { VARIANTS, type PhotoVariant } from "../photos/limits.ts";
import {
  BODY_TYPE_VALUES,
  DRINKING_VALUES,
  KIDS_VALUES,
  POLITICS_VALUES,
  RELIGION_VALUES,
  SMOKING_VALUES,
} from "../profile/options.ts";

/**
 * A crowd of fake profiles for load testing and for trying the app at a realistic size
 * (Phase 7e). Each batch is a few set-based SQL statements, so 5,000 people take seconds.
 *
 * Like the hand-made demo profiles (src/demo/seed.ts, ADR 0020), crowd profiles are
 * flagged `isDemo`, so only testers ever see them, and they have no login. Their photos
 * come from a small shared pool of generated gradients, so a crowd of 20,000 needs 24
 * images rather than 40,000 uploads.
 *
 * This file only imports by relative path, so the local load-test scripts can run it
 * on Node directly (scripts/load-test).
 */

export const CROWD_PREFIX = "crowd_";
export const CROWD_BATCH = 5_000;
export const MAX_CROWD = 20_000;
export const CROWD_POOL_SIZE = 24;
/** Each new crowd member likes this many random others. */
const LIKES_EACH = 8;
/** Share of the crowd members who could have seen the tester that like them. */
const LIKER_SHARE = 0.05;
/** Share of new crowd members given a match, with a short chat, with someone else. */
const MATCH_SHARE = 0.3;

export const crowdId = (n: number) => `${CROWD_PREFIX}${String(n).padStart(6, "0")}`;

/** The shared pool file a crowd photo is served from. */
export function crowdPhotoPath(photoId: string, variant: PhotoVariant): string {
  const slot = parseInt(photoId.slice(0, 8), 16) % CROWD_POOL_SIZE;
  return `demo-crowd/${slot}/${variant}.webp`;
}

/** A clearly artificial photo: a two-colour gradient with a soft circle. No faces. */
export function gradientPng(hue: number, width = 1200, height = 1600): Promise<Buffer> {
  const x = Math.round(width * (0.3 + ((hue * 7) % 40) / 100));
  const y = Math.round(height * (0.3 + ((hue * 13) % 40) / 100));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="hsl(${hue},75%,72%)"/>
      <stop offset="1" stop-color="hsl(${(hue + 50) % 360},55%,38%)"/>
    </linearGradient></defs>
    <rect width="${width}" height="${height}" fill="url(#g)"/>
    <circle cx="${x}" cy="${y}" r="${Math.round(width / 4)}" fill="white" fill-opacity="0.18"/>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Every file in the shared photo pool, in each stored size. */
export async function crowdPoolFiles(): Promise<{ path: string; body: Buffer }[]> {
  const files: { path: string; body: Buffer }[] = [];
  for (let slot = 0; slot < CROWD_POOL_SIZE; slot++) {
    const png = await gradientPng(Math.round((slot * 360) / CROWD_POOL_SIZE));
    for (const [variant, size] of Object.entries(VARIANTS) as [PhotoVariant, number][]) {
      const body = await sharp(png)
        .resize({ width: size, height: size, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      files.push({ path: `demo-crowd/${slot}/${variant}.webp`, body });
    }
  }
  return files;
}

type Executor = { execute(query: SQL): Promise<{ rows: Record<string, unknown>[] }> };

export type CrowdOptions = {
  /** Where the crowd lives: most within 40 km, the rest up to 150 km away. */
  centre: { lat: number; lng: number };
  count?: number;
  /** Someone the crowd should notice: some of those who'd see them like them. */
  likedUserId?: string;
};

const NAMES = {
  woman: [
    "Maya",
    "Priya",
    "Aroha",
    "Sophie",
    "Mei",
    "Isla",
    "Hana",
    "Olivia",
    "Ana",
    "Zara",
    "Ruby",
    "Leilani",
    "Amira",
    "Grace",
    "Tui",
    "Chloe",
    "Nadia",
    "Emma",
    "Lucy",
    "Ngaio",
  ],
  man: [
    "Liam",
    "Tama",
    "Noah",
    "Arjun",
    "Kai",
    "Mateo",
    "Oliver",
    "Wiremu",
    "Ethan",
    "Hiro",
    "Sam",
    "Ben",
    "Rawiri",
    "Leo",
    "Omar",
    "Jack",
    "Finn",
    "Jordan",
    "Tane",
    "Lucas",
  ],
  nonbinary: ["Alex", "Riley", "Sky", "Quinn", "Rowan", "Jesse", "Kit", "Ari"],
};

const LINES = [
  "Hey! How's your week going?",
  "That hike in your photos looks amazing",
  "Ha, same. Coffee or tea person?",
  "I'm free on Saturday if you are",
  "What are you reading at the moment?",
  "Sounds good to me",
  "Have you tried the new place on Ponsonby Rd?",
  "Sorry, slow reply, busy day!",
];

const answered = (values: readonly string[]) => values.filter((v) => v !== "prefer_not_to_say");
const pickFrom = (values: readonly string[], r: SQL) =>
  sql`(${sql.param([...values])}::text[])[1 + floor(${r} * ${values.length})::int]`;

export async function countCrowd(db: Executor): Promise<number> {
  const { rows } = await db.execute(
    sql`select count(*)::int as n from profiles where user_id like ${CROWD_PREFIX + "%"}`,
  );
  return Number(rows[0].n);
}

/**
 * Adds one batch to the crowd and returns how many people it now has. Each person gets
 * a realistic mix of age, gender, who they're looking for, filters, interests, answers,
 * photos and activity, plus likes, some matches and short chats with each other.
 */
export async function addCrowdBatch(db: Executor, options: CrowdOptions): Promise<number> {
  const existing = await countCrowd(db);
  const count = Math.min(options.count ?? CROWD_BATCH, MAX_CROWD - existing);
  if (count <= 0) return existing;
  const from = existing + 1;
  const to = existing + count;
  const inBatch = sql`p.user_id between ${crowdId(from)} and ${crowdId(to)}`;
  const anyone = (r: SQL) =>
    sql`${CROWD_PREFIX} || lpad((1 + floor(${r} * ${to}))::int::text, 6, '0')`;

  // People: gender first, then everything that depends on it.
  await db.execute(sql`
    with raw as (
      select i, random() rg, random() ri, random() ra, random() rb, random() rmin,
        random() rmax, random() rd, random() rdist, random() rbear, random() rname,
        random() r1, random() r2, random() r3, random() r4, random() rh, random() rrel,
        random() rpol, random() rshow, random() ract, random() rnew, random() rp
      from generate_series(${from}::int, ${to}::int) i
    ), g as (
      select *, ${CROWD_PREFIX} || lpad(i::text, 6, '0') id,
        case when rg < 0.47 then 'woman' when rg < 0.94 then 'man' else 'nonbinary' end gen,
        18 + floor(power(ra, 1.7) * 40)::int age,
        case when rdist < 0.85 then 40 * power(rdist / 0.85, 2)
             else 40 + 110 * (rdist - 0.85) / 0.15 end km
      from raw
    ), placed as (
      select *, ST_Project(ST_MakePoint(${options.centre.lng}, ${options.centre.lat})::geography,
        km * 1000, radians(rbear * 360))::geometry pt
      from g
    ), u as (
      insert into users (id, name, email)
      select id, case gen
          when 'woman' then ${pickFrom(NAMES.woman, sql`rname`)}
          when 'man' then ${pickFrom(NAMES.man, sql`rname`)}
          else ${pickFrom(NAMES.nonbinary, sql`rname`)} end,
        id || '@demo.invalid'
      from placed
      returning id, name
    )
    insert into profiles (user_id, first_name, birthdate, gender, interested_in, personality,
      drinking, smoking, kids, body_type, height_cm, religion, politics,
      show_values_on_profile, location, location_updated_at, lifestyle_completed_at,
      onboarding_completed_at, age_min, age_max, max_distance_km, last_active_at, created_at,
      is_demo)
    select p.id, u.name, (current_date - make_interval(years => age, days => floor(rb * 364)::int))::date,
      gen::gender,
      case
        when gen = 'woman' and ri < 0.85 then array['man']::gender[]
        when gen = 'man' and ri < 0.85 then array['woman']::gender[]
        when gen <> 'nonbinary' and ri < 0.93 then array[gen]::gender[]
        when gen = 'nonbinary' and ri < 0.4 then array['woman', 'man']::gender[]
        else array['woman', 'man', 'nonbinary']::gender[] end,
      floor(rp * 101)::int,
      ${pickFrom(answered(DRINKING_VALUES), sql`r1`)}::drinking,
      ${pickFrom(answered(SMOKING_VALUES), sql`r2`)}::smoking,
      ${pickFrom(answered(KIDS_VALUES), sql`r3`)}::kids,
      case when r4 < 0.6 then ${pickFrom(answered(BODY_TYPE_VALUES), sql`(r4 / 0.6)`)}::body_type end,
      150 + floor(rh * 45)::int,
      case when rrel < 0.55 then ${pickFrom(answered(RELIGION_VALUES), sql`(rrel / 0.55)`)}::religion end,
      case when rpol < 0.55 then ${pickFrom(answered(POLITICS_VALUES), sql`(rpol / 0.55)`)}::politics end,
      rshow < 0.4,
      ST_SetSRID(ST_MakePoint(round(ST_X(pt)::numeric, 2), round(ST_Y(pt)::numeric, 2)), 4326),
      now(), now(), now(),
      greatest(18, age - 2 - floor(rmin * 8)::int),
      least(100, age + 2 + floor(rmax * 12)::int),
      case when rd < 0.05 then 2 when rd < 0.15 then 5 when rd < 0.35 then 10
           when rd < 0.65 then 25 when rd < 0.85 then 50 when rd < 0.95 then 100 else 200 end,
      case when ract < 0.08 then now() - make_interval(days => 31 + floor(ract * 100)::int)
           else now() - make_interval(secs => power(ract, 2) * 20 * 86400) end,
      now() - make_interval(secs => rnew * 180 * 86400),
      true
    from placed p join u on u.id = p.id`);

  // Three to eight interests each.
  await db.execute(sql`
    insert into profile_interests (user_id, interest_id)
    select p.user_id, x.id from profiles p
    cross join lateral (
      select id from interests where p.user_id is not null
      order by random() limit 3 + floor(random() * 6)::int) x
    where ${inBatch}`);

  // One to three photos each, served from the shared pool.
  await db.execute(sql`
    insert into photos (user_id, position, width, height)
    select p.user_id, n, 1200, 1600 from profiles p
    cross join lateral generate_series(0,
      case when p.user_id is null then 0 else floor(random() * 2.5)::int end) n
    where ${inBatch}`);

  // Likes for random others, spread over the last month.
  await db.execute(sql`
    insert into likes (liker_id, liked_id, created_at)
    select a, b, now() - make_interval(secs => random() * 30 * 86400) from (
      select ${CROWD_PREFIX} || lpad(i::text, 6, '0') a, ${anyone(sql`random()`)} b
      from generate_series(${from}::int, ${to}::int) i, generate_series(1, ${LIKES_EACH}) k
    ) x where a <> b
    on conflict do nothing`);

  // Some matches, each with a short chat.
  await db.execute(sql`
    with pairs as (
      select distinct least(a, b) ua, greatest(a, b) ub from (
        select ${CROWD_PREFIX} || lpad(i::text, 6, '0') a, ${anyone(sql`random()`)} b
        from generate_series(${from}::int, ${to}::int) i where random() < ${MATCH_SHARE}
      ) x where a <> b
    ), l as (
      insert into likes (liker_id, liked_id)
      select ua, ub from pairs union all select ub, ua from pairs
      on conflict do nothing
    ), m as (
      insert into matches (user_a, user_b)
      select ua, ub from pairs
      on conflict do nothing
      returning user_a, user_b
    )
    insert into messages (user_a, user_b, sender_id, body, created_at, read_at)
    select m.user_a, m.user_b, case when random() < 0.5 then m.user_a else m.user_b end,
      ${pickFrom(LINES, sql`random()`)}, t.ts, t.ts + interval '10 minutes'
    from m cross join lateral (
      select now() - make_interval(secs => random() * 14 * 86400) ts
      from generate_series(1, 2 + floor(random() * 25)::int) where m.user_a is not null
    ) t`);

  // Some of the people who could have seen them like them. A real like means you were
  // in that person's results, so likers must be active and you must fit their filters:
  // their gender preference, age range and distance.
  if (options.likedUserId) {
    await db.execute(sql`
      insert into likes (liker_id, liked_id)
      select p.user_id, t.user_id from profiles p, profiles t
      where t.user_id = ${options.likedUserId} and ${inBatch}
        and t.gender = any(p.interested_in)
        and extract(year from age(current_date, t.birthdate))::int between p.age_min and p.age_max
        and ST_DWithin(p.location::geography, t.location::geography, p.max_distance_km * 1000)
        and p.last_active_at > now() - interval '30 days'
        and random() < ${LIKER_SHARE}
      on conflict do nothing`);
  }
  return to;
}

/** Deletes the whole crowd; everything they own goes with them (cascade). */
export async function removeCrowd(db: Executor): Promise<number> {
  const { rows } = await db.execute(
    sql`with gone as (delete from users where id like ${CROWD_PREFIX + "%"} returning 1)
        select count(*)::int as n from gone`,
  );
  return Number(rows[0].n);
}
