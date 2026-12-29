# RevMi 16.0 — Zespoły 2027

Przygotowanie RevMi pod ekipę 10+ osób. Działa na tej samej bazie — nowe pola mają wartości domyślne, nic nie trzeba migrować.

## Co nowego
- **Zespoły** (dawniej „Oddziały”) — każdy zespół widzi te same zlecenia, ma bus, sprzęt i **lidera**.
  Lider dostaje rolę „Lider zespołu” (dawny „Kierownik oddziału”): akceptuje zamknięcia swojego zespołu, widzi saldo swojego zespołu, dodaje taski.
- **Zamknięcie zlecenia** — zdjęcia zawsze obowiązkowe (min. 1 albo więcej wg zespołu). Bez zdjęć zamyka **tylko administrator** i musi podać powód.
  Zamknięcie przez pracownika/lidera trafia do **Akceptacji** (administrator, dyspozytor, lider zespołu): „Akceptuj” (opcjonalnie od razu dopisuje zarobek) albo „Do poprawy” (zlecenie wraca do realizacji z komentarzem).
- **Saldo** — „Dopisz do salda”: kwota, godziny × stawka, akord (ilość × stawka) albo dniówki; dla jednej osoby albo całego zespołu. Bez automatycznych stawek.
  Zaliczka = pieniądze już wydane, zmniejsza „do odebrania”. Wypłaty („Rozliczono”) — jak dotąd w zakładce Wypłaty.
- **Pulpit pracownika** — na start: zarobione w tym miesiącu, do odebrania, dziś / tydzień, najbliższe zlecenia zespołu, taski, zlecenia do poprawy.
- **Moje finanse** — dziś / tydzień / miesiąc / rok / cały okres, wykres 12 miesięcy, historia pozycji, wypłaty.
- **Taski** — zadania wewnętrzne dla osoby albo całego zespołu, z terminem i priorytetem.
- **Menu** — scalone moduły (jedna pozycja, zakładki u góry): Finanse i wyniki (Finanse, Wyniki, Statystyki, Analityka, Należności, Działy),
  Zespoły (Zespoły, Pracownicy, Saldo, Wypłaty, Czas pracy), Kalendarz i grafik (+ Mapa dnia), Flota (+ Koszty floty),
  RevBot (Asystent, Wyceny AI, Automatyzacje), B2B (Hotele, Partnerzy, Deweloperzy, Konta klientów), Strona WWW (+ Realizacje).

## Pliki
Nowe: `lib/zespoly.js`, `src/models-zespoly.js`, `src/services/zespoly.js`, `src/routes/zespoly.js`, `Public/revmi/app-zespoly.js`, `tests/zespoly.test.js`.
Zmienione: `src/models.js` (Task.approval, Branch.leader), `src/app.js`, `src/routes/tasks.js`, `src/routes/team.js`, `src/routes/dashboard.js`,
`src/routes/v2/team.js`, `lib/v11-input.js`, `Public/revmi/*` (index.html, sw.js, app.css, app-core, app-views, app-biz, app-v8, app-main), `package.json`.

## Poprawka przy okazji
Saldo liczyło się w trzech miejscach na trzy sposoby (w `/v2/earnings` potrącenia odejmowały się podwójnie). Teraz wszędzie jest `lib/zespoly.js → balance()`:
do odebrania = zarobki + premie − potrącenia − zaliczki. Przy „Rozliczono” koszt firmy = zarobione (razem z zaliczkami), wypłata = do odebrania.

## API (`/api/zespoly/*`)
`GET me/finanse` · `GET|POST saldo` · `GET akceptacje` · `POST akceptacje/:id` · `GET|POST taski` · `PATCH|DELETE taski/:id` · `GET liczniki`
