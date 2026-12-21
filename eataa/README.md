# EATAA website

A one-page site for Empower AccounTechs & Administration.

The idea: four services weigh on the words "Your business". Take them off, by tapping, dragging, using the keyboard or scrolling, and the letters stand up. The four slabs become the four thick arms of the EATAA logo.

## Run it

```bash
npm install
npm run dev      # work on it
npm run build    # finished site in dist/
npm run preview  # check the finished site
```

`dist/` is plain files. Upload it to any web host. It works from a domain root or a subfolder.

## Where things are

| Path | What it holds |
|---|---|
| `index.html` | All the words you see at first, in reading order. The page is complete without JavaScript |
| `src/styles.css` | Colours, type and layout |
| `src/hero/` | The opening. `model.js` decides what happens, `view-gl.js` and `view-svg.js` draw it |
| `src/services.js`, `src/stage/` | The 3D scene behind the services: 192 chevrons that re-form for each one |
| `src/type/` | Capital letters that grow taller without distorting |
| `src/contact/composer.js` | Writes the visitor's email |
| `public/` | Logo, portraits, font, contact card and still pictures of the 3D scenes |

## Good to know

- **The enquiry form opens the visitor's own email app.** Nothing is sent by the site itself. To receive enquiries directly, change the `submit` handler in `composer.js` to post to a form service or your own endpoint.
- **Changing a phone number or the email address?** They are in three places: `index.html`, `src/contact/composer.js` and `public/eataa.vcf`. Messages shown after an action, such as "Email address copied", are in the scripts.
- **3D is optional.** Without a graphics card, with data saver on, or with reduced motion switched on, the same page appears with drawn letters and still pictures. While reviewing, add `?3d=always` or `?3d=never` to the address to choose one.
- **The services fit themselves to the screen.** They stay in place and wipe into each other when all their words fit: `FITS` in `services.js` tries a roomy layout, then a tighter one, then one with the parts in rows. On phones and very low windows they simply follow one another.
- **The font file is a subset.** `public/fonts/archivo-eataa.woff2` is Archivo (SIL Open Font License) with Latin characters only.
- **Changing a big heading?** The capitals come from `src/type/letters.json`, which holds only the letters in use. `J`, `Q`, `X`, `Z` and `6` are missing. Add them in `scripts/bake-letters.py` and run it again.

## Scripts

The first two need `npm run dev` running and Playwright installed.

| Script | Makes |
|---|---|
| `node scripts/stills.mjs <dev address>` | `public/stills/`, the pictures used when 3D is off, in two sizes |
| `node scripts/share-image.mjs <dev address>` | `public/brand/share.jpg`, shown when the site is shared |
| `node scripts/single-file.mjs <file.html>` | The whole site in one file, handy for sending a preview |
