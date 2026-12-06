# ReisoVedlys – GTFS ir paskyrų svetainė

**Kūrėjas:** Aisttiiss. Pirmoji diegimui paruošta versija. Pati svetainė iki jos paskelbimo neturi veikiančios internetinės nuorodos. Nauji naudotojai / slaptažodžiai veiks tik sukūrus savo Supabase projektą ir įrašius **viešą** kliento konfigūraciją.

## Kas veikia

- Kasdien GitHub Actions atsisiunčia oficialų `https://www.stops.lt/vilnius/vilnius/gtfs.zip`, sukuria dienos ir kitų 2 dienų reisų JSON (Vilniaus laiku). Pirminis failas gali būti didelis, bet į svetainę siunčiama tik naudinga reisų santrauka.
- GTFS `routes.txt`, `trips.txt`, `stops.txt`, `stop_times.txt`, `calendar.txt`, `calendar_dates.txt`. Parenkama **pirmos stotelės išvykimo**, o ne atvykimo, valanda. Kalendoriaus išimtys ir krypčių pradinės/galinės stotelės atskiriamos. Maršrutai žymimi `A 2`, `T 2`, `A 2G` ir nesujungiami.
- Svetainėje tikras išvykimų sąrašas, datos ir krypčių pasirinkimas, valandų filtrai, laisva paieška, pažymėti keli reisai, savo pamainos sudarymas.
- Registracija el. paštu / slaptažodžiu, prisijungimas ir slaptažodžio atkūrimas per Supabase Auth.
- **Privačios pamainos** duomenų bazėje su Row Level Security: naudotojas gali matyti ir keisti tik savo įrašus. JSON eksportas/importas išlaiko v0.7.x Android `reisovedlys-shifts` struktūrą.

## 1. Sukurkite nemokamą Supabase projektą

1. Registruokitės https://supabase.com. Pasirinkite **New project** ir savo projektą.
2. **SQL Editor → New query**: įkelkite `supabase/schema.sql`, paleiskite SQL.
3. **Authentication → Providers → Email**: palikite el. pašto/slaptažodžio registraciją. Rekomenduojama įjungti el. pašto patvirtinimą (tam Supabase siunčia patvirtinimo laiškus; taikomi jų limitai).
4. **Authentication → URL Configuration**: `Site URL` ir `Redirect URLs` nustatykite į būsimos GitHub Pages svetainės URL, pvz. `https://aisttiiss.github.io/reisovedlys-web/` ir `https://aisttiiss.github.io/reisovedlys-web/**`. Būkite atidūs šakai ir saugyklos pavadinimui.
5. **Project Settings → API** (arba Connect / API Keys): nusikopijuokite **Project URL** ir **publishable key** (senesniuose projektuose `anon` key). Įrašykite juos į `docs/config.js`.
6. **NIEKADA** nedėkite į HTML ar GitHub `service_role`, `secret key`, duomenų bazės slaptažodžių arba naudotojų slaptažodžių. `publishable` / `anon` raktas yra viešai naudojamas kliente ir apsaugotas per RLS.

## 2. Įkelkite į GitHub ir paskelbkite svetainę

1. Susikurkite viešą GitHub saugyklą, pvz. `reisovedlys-web`.
2. Įkelkite visą šio archyvo turinį į **šaknį**, išsaugant `.github/workflows/site.yml` (taip pat `docs/`, `tools/`, `supabase/`).
3. **Settings → Pages → Build and deployment → Source = GitHub Actions**. (Ne „Deploy from a branch“: mūsų `site.yml` generuoja išvykimus prieš publikavimą.)
4. **Actions → Publish website and update Vilnius GTFS → Run workflow**. Sėkmingai įvykdžius puslapis atsiras Pages adresu.
5. Pakartotiniai atnaujinimai numatyti **kasdien 03:25 UTC** (Lietuvoje 05:25 žiemą arba 06:25 vasarą). „GitHub Actions“ planuotos užduotys gali vėluoti, o viešose neaktyviose saugyklose po ilgo neveiklumo būti pristabdomos. Prireikus naudokite `Run workflow` rankiniu būdu.

**Svarbu:** jeigu GTFS atsisiuntimas nepavyksta, naujas puslapis NEBUS paskelbtas. Ankstesnė publikuota svetainė liks, tačiau naujų dienų tvarkaraščių gali nebūti. Nepateikiame pasenusių duomenų kaip šiandieninių.

## 3. Kasdienis GTFS atnaujinimas

Workflow siunčia oficialų GTFS ZIP tik vieną kartą kiekvieno paleidimo metu ir jo neįkelia į Git. Generuoja `docs/data/YYYY-MM-DD.json` trims dienoms ir `status.json`. Puslapis kiekvieną kartą atidarant parsisiunčia naujausią parengtos dienos failą. Nereikia lankytojams siųstis viso didelio GTFS ZIP. Tam reikia sėkmingai veikiančio GitHub Actions, o ne vien statinio GitHub Pages.

Paleisti lokaliai turint GTFS ZIP:

```bash
python tools/gtfs_build.py --zip ./gtfs.zip --out docs/data --date 2026-12-06 --days 3
python -m http.server 8000 -d docs
```

Be `docs/data/` svetainė parodys aiškų pranešimą, kad pirmiausia reikia paleisti GTFS generavimą. Jei nėra Supabase konfigūracijos, tvarkaraštį bus galima naršyti, bet registracija ir pamainų saugojimas debesyje neveiks.

## 4. Kaip vartotojai naudos

- Registracija / prisijungimas el. paštu ir slaptažodžiu.
- Pasirinkti datą → maršrutą → kryptį → valandų intervalą → pažymėti reisus → **Įtraukti pažymėtus**.
- Įrašyti pamainos pavadinimą → **Išsaugoti paskyroje**. Kituose įrenginiuose prisijungus prie tos pačios paskyros matomos savos pamainos.
- **Eksportuoti JSON** → Android „ReisoVedlys“ → **Dienos reisų seka → Importuoti pamainas iš JSON**.
- Android aplikacijos automatinis sinchronizavimas su Supabase **dar neįdiegtas**. Android šiuo metu skaito JSON; automatinį debesijos sinchronizavimą reikėtų programuoti atskirai.
- Iš naujo parsiuntus GTFS gali pasikeisti vidiniai trip_id: Android turi sutikrinti maršrutą, išvykimo laiką ir stoteles. Jei reisas panaikintas – jį reikia pakeisti, o ne automatiškai spėti.

## Sauga ir ribojimai

- Paruoštas RLS SQL: `select/insert/update/delete` tik `auth.uid() = user_id`. Registracijos slaptažodžių programa nesaugo, juos valdo Supabase Auth. Nėra administratoriaus matymo į svetimas pamainas.
- Svetainė neapsaugo nuo GTFS pasikeitimo tarp pamainos sukūrimo ir važiavimo datos – prieš naudojimą patikrinkite tvarkaraščius.
- Free plano duomenų ir el. laiškų limitai, galimas projekto pristabdymas dėl neveiklumo. Tikram produkciniam naudojimui verta turėti atsargines kopijas ir stebėseną.
- Jei bus naudojami tikri asmens duomenys, prieš viešą leidimą paruoškite privatumo politiką ir suvaldykite duomenų valdytojo įsipareigojimus.

## Patikra

`python -m unittest discover -s tests -v` testuoja GTFS kalendoriaus išimtis, pirmai stotelei naudojamą `departure_time` ir A/T/A2G skirtis. `node --check docs/app.js` tikrina JavaScript sintaksę. Supabase autentifikacija ir tikras kasdienis GTFS atsisiuntimas turi būti tikrinami **paskelbus savo projekte**: autentifikavimo serveris ir interneto ryšys čia neprieinami.
