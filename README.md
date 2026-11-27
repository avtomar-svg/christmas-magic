# Christmas Magic: Santa Portrait Website

Visitors open one link, upload a photo, and an AI image model dresses them in a red Santa outfit in front of a snowy, fairy-lit Christmas scene while keeping their face recognisable. They get a greeting card image (portrait, "Merry Christmas!" message and quote) to download or share on WhatsApp and other apps. No accounts, no stored photos.

## How it works

```
Browser (public/)                         Vercel serverless function (api/transform.js)
─────────────────                         ─────────────────────────────────────────────
1. Visitor picks a photo
2. Browser checks type/size, resizes to
   1280px and re-encodes as JPEG
   (strips GPS/location metadata)
3. POST /api/transform  ───────────────▶  4. Validates consent, file type (magic bytes), size
                                          5. Rate-limits by IP + optional daily cap
                                          6. Sends photo + prompt to Gemini or OpenAI
                                             using the secret key from env variables
8. Shows portrait, builds the card  ◀──── 7. Returns the portrait (nothing is saved)
   on a canvas, download / share
```

The API key only ever exists on the server. The browser never sees it.

## Files

```
christmas-magic/
├── api/transform.js     serverless function: validation, rate limits, AI call
├── public/index.html    page structure and the hand-drawn SVG scene
├── public/styles.css    design: palette, gilded frame, responsive layout
├── public/app.js        snow, upload, API call, card image, download, share
├── public/og-image.jpg  preview picture shown when the link is pasted into chats
├── vercel.json          function timeout + security headers
├── .env.example         every setting, documented
└── package.json
```

There are no dependencies to install. The function uses Node's built-in `fetch`.

## 1. Get an AI image API key (pick one)

**Google Gemini (recommended for a public link).** Low cost per image and very good at keeping a person's likeness.
1. Go to Google AI Studio (aistudio.google.com), sign in, and choose **Get API key**.
2. Make sure billing is enabled on the project, because image generation isn't available on the free tier in most regions.
3. Default model: `gemini-2.5-flash-image`. You can change it with `GEMINI_IMAGE_MODEL` if Google releases a newer image model.

**OpenAI.**
1. Go to platform.openai.com, then **API keys**, then create a key.
2. Your organisation may need to complete verification before it can use the image models.
3. Default model: `gpt-image-1` with `input_fidelity=high`, which preserves faces more closely. `OPENAI_IMAGE_QUALITY=medium` is much cheaper than `high`.

Pricing changes, so check the provider's current pricing page. As a rough guide when this was written, Gemini cost a few US cents per image and OpenAI's high-quality portrait size cost roughly 20 to 25 cents.

**Set a spending limit or budget alert in the provider's billing dashboard.** A public link can be shared far more widely than you expect.

## 2. Deploy to Vercel (about 5 minutes)

**Option A: GitHub + Vercel dashboard (easiest)**
1. Create a new GitHub repository and upload the contents of this folder (or `git push` it).
2. Go to vercel.com, sign in with GitHub, choose **Add New → Project**, and import the repository.
3. Framework preset: **Other**. Leave build and output settings empty, because `vercel.json` already sets them.
4. Before clicking Deploy, open **Environment Variables** and add:
   - `GEMINI_API_KEY` = your key (or `OPENAI_API_KEY`)
   - `RATE_LIMIT_PER_HOUR` = `5`
   - `DAILY_GENERATION_LIMIT` = for example `300`
5. Click **Deploy**. You get a public link like `https://christmas-magic.vercel.app`.

**Option B: Vercel CLI**
```bash
npm i -g vercel
cd christmas-magic
vercel                      # first deploy, answer the prompts
vercel env add GEMINI_API_KEY production
vercel env add RATE_LIMIT_PER_HOUR production
vercel env add DAILY_GENERATION_LIMIT production
vercel --prod               # deploy with the variables applied
```

Note: Vercel's free Hobby plan is for personal, non-commercial projects. If you're running this for a company campaign, use the Pro plan.

If a deploy ever complains about `maxDuration`, change `120` to `60` in `vercel.json`.

## 3. After the first deploy

1. **Link preview:** in `public/index.html`, replace `https://YOUR-SITE.vercel.app/og-image.jpg` with your real domain, then redeploy. This makes WhatsApp show the Christmas picture when someone pastes the link.
2. **Lock the API to your site:** add `ALLOWED_ORIGINS=https://your-site.vercel.app` (comma-separate several domains, no trailing slash) and redeploy.
3. **Shared rate limits (recommended):** serverless functions run on many short-lived instances, so the built-in memory counter is only a best effort. For limits that hold everywhere, add a free Upstash Redis database: in Vercel open **Storage** (or the Marketplace), add **Upstash Redis**, connect it to the project, then make sure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set. No code change needed.

## Keeping the API key secure

- Keys are read only from `process.env` inside `api/transform.js`, which runs on Vercel's servers. They are never sent to the browser or written into front-end files.
- Never put a key in `index.html`, `app.js`, or anything under `public/`. Everything in `public/` is downloadable by anyone.
- For local testing, put keys in `.env.local`. It's already in `.gitignore`, so it won't be committed.
- If a key ever leaks, revoke it in the provider dashboard, create a new one, update it in Vercel, and redeploy.

## Privacy and safety

- **No storage.** The photo is held in memory for one request and then discarded. Nothing is written to disk, a database, or logs (errors are logged without image data). Responses carry `Cache-Control: no-store`.
- **Location data removed.** The browser re-encodes the photo before upload, which drops EXIF metadata such as GPS coordinates.
- **Consent.** Visitors must confirm the photo is theirs or that everyone in it agreed, and the server rejects requests without that confirmation.
- **The AI provider.** The photo is sent to Google or OpenAI to be edited. Both say API data isn't used to train their models by default, but they may keep requests for a limited time for abuse monitoring. Review their current API data policies and update the privacy note in the page footer if your situation needs different wording.
- **Content safety.** Both providers apply their own moderation. Blocked requests get a friendly message.
- **Upload validation.** In the browser: image types only, 20 MB maximum, at least 256 px. On the server: JPG, PNG or WebP only, checked by file signature rather than file name, 4 MB maximum after resizing.
- **Security headers.** `vercel.json` adds a strict Content Security Policy, blocks framing, and disables camera, microphone and location access.

## Local development

```bash
npm i -g vercel
cp .env.example .env.local    # add your key
vercel dev                     # http://localhost:3000
```

## Customising

- **The look of the portrait:** edit `PROMPT` at the top of `api/transform.js`. It already asks the model to preserve identity and not add a beard covering the face.
- **Greeting and quote:** they appear in `public/index.html` (on the page) and at the top of `public/app.js` (on the downloadable card). Change both.
- **Colours:** CSS variables at the top of `public/styles.css`.

## Troubleshooting

| What you see | Likely cause and fix |
|---|---|
| "The portrait service isn't set up yet" | No API key in Vercel's environment variables, or you added it after deploying. Add it and redeploy. |
| "This photo couldn't be transformed" | The provider rejected the photo or the model name. Check the function logs in Vercel (**Deployments → Functions**), and check `GEMINI_IMAGE_MODEL` / `OPENAI_IMAGE_MODEL`. |
| "The magic workshop is very busy" | Provider rate limit or no billing on the provider account. |
| "The transformation took too long" | The provider was slow. Try again, or use OpenAI `medium` quality. |
| "Requests from this site aren't allowed" | `ALLOWED_ORIGINS` doesn't exactly match the address in the browser bar. |
| iPhone photo won't open on a computer | Some desktop browsers can't read HEIC. Phones convert automatically; on a computer, use a JPG. |

## Using Netlify instead

Vercel is recommended because this project is set up for it with zero configuration. Netlify works too, but its functions use a different format: you'd move `api/transform.js` to `netlify/functions/transform.mjs`, adapt the handler to Netlify's `(request) => Response` style, and add a redirect from `/api/transform` to `/.netlify/functions/transform`.
