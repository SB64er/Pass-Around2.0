-- AUTOMATISCH ERZEUGT von scripts/import-cards.mjs – Standarddecks (85 Karten, 12 Decks).
-- Quelle: data/Pass_Around_Kartenliste.txt. Fragetexte unverändert übernommen.
insert into public.decks (id, owner_id, kind, name, color, version) values ('std1', null, 'std', 'Weed & Hash', '#9fe870', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s1-1', 'std1', 'Fav Strain', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s1-2', 'std1', 'Fav Hash-Art (Static, Frozen, Dry)', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s1-3', 'std1', 'Smöker Brand', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s1-4', 'std1', 'Weed-Art (Blüten, Hash, Edibles, Rosin)', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s1-5', 'std1', 'Wie würd dini eigeti Strain heisse?', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s1-6', 'std1', 'Wie würd dini eigeti Strain schmecke und rieche?', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std2', null, 'std', 'Smoke Culture', '#b7a6ff', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s2-1', 'std2', 'Fav Moment zum Smökä', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s2-2', 'std2', 'Best Ausrede für zum go Smökä', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s2-3', 'std2', 'Grund zum go Smökä', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s2-4', 'std2', 'Ways not getting caught smokä in public', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s2-5', 'std2', 'Wäg zum Schmuggel', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s2-6', 'std2', 'Must-have at Smoke-Sesh', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s2-7', 'std2', 'Must-have im Trap House', 7)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s2-8', 'std2', 'Wie erkänsch en Stoner?', 8)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s2-9', 'std2', 'Wie würd din eigene Coffeeshop heisse?', 9)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s2-10', 'std2', 'Welche 3 Sache ghöred is Stoner-Survival-Kit?', 10)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std3', null, 'std', 'Smoke Spots & Locations', '#ffb86b', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s3-1', 'std3', 'Best Smök-Spot erlebt', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s3-2', 'std3', 'Wo wotsch einä smoke before dead?', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s3-3', 'std3', 'Land, wo Weed legal isch', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s3-4', 'std3', 'Ort zum Edibles näh', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s3-5', 'std3', 'Uf welchem Planet würsch einä smökä?', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s3-6', 'std3', 'Was isch de schönsti Sunset-Spot?', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s3-7', 'std3', 'Wohi würsch dich jetzt teleportiere?', 7)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s3-8', 'std3', 'Uf welchem fiktionale Ort würsch gern e Sesh verbringe?', 8)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std4', null, 'std', 'Munchies & Drinks', '#ff8fa3', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s4-1', 'std4', 'Fav Druff Food', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s4-2', 'std4', 'Best Smök-Getränk', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s4-3', 'std4', 'Death Row Meal', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s4-4', 'std4', 'Was isch de best Midnight-Munchie?', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s4-5', 'std4', 'Was isch komplett overrated als Munchie?', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s4-6', 'std4', 'Nur no eis Getränk für alli zukünftige Sessions – welches?', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s4-7', 'std4', 'Was wär dini perfekti Munchie-Platte für 20 CHF?', 7)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s4-8', 'std4', 'Was isch de grössti Kühlschrank-Jackpot?', 8)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std5', null, 'std', 'Musik & Artists', '#7fd8ff', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s5-1', 'std5', 'Fav Reggae-Song', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s5-2', 'std5', 'Stoned Studio-Sesh with?', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s5-3', 'std5', 'Welche 3 Songs müend uf dini Smoke-Playlist?', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s5-4', 'std5', 'Mit welchem Rapper oder Musiker wär e Sesh legendär?', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s5-5', 'std5', 'Welcher Song bringt Summer-Sesh-Vibes?', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s5-6', 'std5', 'Welcher Song passt perfekt zu ere nächtliche Autofahrt als Mitfahrer?', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s5-7', 'std5', 'Welches Musikvideo würsch gern live miterlebe?', 7)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s5-8', 'std5', 'Welchen Künstler würsch für e privati Mini-Show buche?', 8)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s5-9', 'std5', 'Nur no einen Künstler für de Rest vom Jahr – wer?', 9)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std6', null, 'std', 'Filme, Serien & Games', '#ffd866', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s6-1', 'std6', 'Fav Stoner-Charakter', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s6-2', 'std6', 'Best Smöker-Spiel', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s6-3', 'std6', 'Best Smöker-Film oder Serie', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s6-4', 'std6', 'Best Drug-Film oder Serie', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s6-5', 'std6', 'Welcher Film wird stoned 10× besser?', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s6-6', 'std6', 'Mit welchem Game-Charakter würsch chille?', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s6-7', 'std6', 'In welchem Film-Universum würsch gern e Nacht verbringe?', 7)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std7', null, 'std', 'Lamarundi', '#c3f5a0', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s7-1', 'std7', 'Lamarundi Stoner', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s7-2', 'std7', 'Lamarundi Songs', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s7-3', 'std7', 'Lamarundi Film', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s7-4', 'std7', 'Lamarundi Citys', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std8', null, 'std', 'Storytime & Erfahrungen', '#f7a8ff', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s8-1', 'std8', 'Was isch dini lustigste Stoned-Story?', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s8-2', 'std8', 'Was isch din unnötigste Kauf, wo du high gmacht hesch?', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s8-3', 'std8', 'Was isch dini längsti Sidequest?', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s8-4', 'std8', 'Was hesch stoned gsuecht, obwohl’s direkt vor dir gsi isch?', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s8-5', 'std8', 'Was isch din grösste Fressflash gsi?', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s8-6', 'std8', 'Welcher Gedanke isch stoned deep gsi, aber nüchtern gar nöd?', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std9', null, 'std', 'High Thoughts & Fantasie', '#8ef0d0', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s9-1', 'std9', 'Welche Verschwörungstheorie chöntsch zum Spass verteidige?', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s9-2', 'std9', 'Welches Tier gseht immer stoned us?', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s9-3', 'std9', 'Wenn Aliens eine vo de Runde mitnehmed, wer wär’s?', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s9-4', 'std9', 'Wenn du unsichtbar wärsch, was wär dini ersti Sidequest?', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s9-5', 'std9', 'Wie würd en Stoner-Film über dini Gruppe heisse?', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s9-6', 'std9', 'Zu welere Gruppe würsch gern ghöre?', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s9-7', 'std9', 'Was staht uf diner Stoner-Bucket-List?', 7)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std10', null, 'std', 'Entweder oder', '#ffcf9e', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s10-1', 'std10', 'Berggipfel, Strand oder Grossstadt-Dach?', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s10-2', 'std10', 'Musik, Snacks oder Filme – du dörfsch nur eis behalte.', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s10-3', 'std10', 'Nie meh Munchies oder nie meh Musik während ere Sesh?', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s10-4', 'std10', 'Lieber 10 % z’high oder 10 % zwenig high?', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s10-5', 'std10', 'Süss oder salzig?', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s10-6', 'std10', 'Nie meh Filme oder nie meh Games?', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s10-7', 'std10', 'Hütte im Wald oder Penthouse über de Stadt?', 7)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s10-8', 'std10', 'Sonnenuntergang am Meer oder Sternenhimmel i de Berge?', 8)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std11', null, 'std', 'Community & Friends', '#a8c8ff', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s11-1', 'std11', 'Mit wem würsch einä smökä (Dead/Alive)?', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s11-2', 'std11', 'Welche berühmti Person würsch niemals zu ere Sesh ilade?', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s11-3', 'std11', 'Wer würd am eheste behaupte, dass er gar nöd high isch?', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s11-4', 'std11', 'Perfekti Sesh allei oder mittelmässigi Sesh mit all dine Kollege?', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s11-5', 'std11', 'Was isch die grössti Green Flag bi eme Sesh-Buddy?', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s11-6', 'std11', 'Was isch die grössti Red Flag bi eme Sesh-Buddy?', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.decks (id, owner_id, kind, name, color, version) values ('std12', null, 'std', 'Lifestyle & Aktivitäten', '#e2f56b', 1)
  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s12-1', 'std12', 'Aktivität für nach em Smökä', 1)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s12-2', 'std12', '420-Day-Idee', 2)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s12-3', 'std12', 'Typischi Sidequest', 3)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s12-4', 'std12', 'Was macht e perfekti Runde us?', 4)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s12-5', 'std12', 'Was isch dini ultimativi Late-Night-Aktivität?', 5)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
insert into public.deck_cards (id, deck_id, text, pos) values ('s12-6', 'std12', 'Nenne öbis us em Grisig', 6)
  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();
