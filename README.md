# Cottonil Factures

Logiciel Windows hors ligne pour un importateur : il enregistre la facture d'importation (en USD ou en DA, avec les frais), puis en tire des factures de vente numérotées, une par acheteur, en déduisant ce qui est vendu.

## Ce que fait le logiciel

- Factures principales : saisie ou collage depuis Excel, conversion USD → DA, frais répartis sur chaque article.
- Factures de vente et avoirs : numérotation `NN/AAAA` sans trou, mentions du décret 05-468 (RC, NIF, NIS, ART), droit de timbre en espèces, montant en lettres en français, anglais ou arabe.
- Une facture validée ne peut plus être modifiée ni supprimée : la base SQLite le refuse. On peut seulement la marquer payée ou l'annuler.
- Documents : PDF et images (factures scannées) rattachés à une facture.
- Sauvegarde automatique une fois par jour dans un dossier choisi (clé USB ou disque), et restauration.
- Export CSV des ventes pour le comptable.
- Interface en français et en arabe.

Les données sont dans `%APPDATA%\dz.cottonil.factures\` : `factures.sqlite` et le dossier `fichiers`.

## Développement

```
npm install
npm run dev
```

`npm run dev` ouvre l'interface dans un navigateur (les données vont alors dans IndexedDB). `npm run tauri dev` ouvre la vraie fenêtre Windows ; il faut Rust et les outils C++ de Visual Studio.

## Fabriquer l'installateur

Chaque envoi sur la branche `main` lance le workflow GitHub Actions « Installateur Windows ». Le fichier `Cottonil Factures_x.y.z_x64-setup.exe` se télécharge dans l'onglet Actions, rubrique « Artifacts ».

Pour une nouvelle version, changer le numéro dans `package.json`, `src-tauri/tauri.conf.json` et `src-tauri/Cargo.toml`. Le client installe la nouvelle version par-dessus l'ancienne : ses données restent.

L'installateur n'est pas signé. Windows affiche « Windows a protégé votre ordinateur » : cliquer sur « Informations complémentaires », puis « Exécuter quand même ». Si Smart App Control est activé sur le PC, il bloque l'installateur sans proposer ce choix.
