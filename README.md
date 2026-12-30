# Avrux Brewery

A private brew log and a Hebrew shop where neighbours order beer.

| Address | Who | What |
| --- | --- | --- |
| `/` | everyone | Home: links to the shop and to the admin |
| `/shop` | everyone | Open sales and the order form |
| `/order/<id>` | whoever has the link | Payment details and order status |
| `/admin` | you, by Google sign-in | Beers, sales, orders, payment details |
| `/mcp/<token>` | Claude | Reads and edits the same data |

One Cloudflare Worker serves the site, takes orders and hosts the Claude connector. Data is in Firestore.

## Set up (once)

Needs Node 22.18+ (`nvm use`), then `npm install`.

**1. Firebase**, at <https://console.firebase.google.com>
1. Create a project. Under **Firestore Database**, create a database in production mode.
2. Under **Authentication > Sign-in method**, enable **Google**. Under **Settings > Authorized domains**, add your site's domain.
3. Under **Project settings > Your apps**, add a **Web app** and copy its values into `.env.production`.
4. Deploy the security rules:
   ```sh
   npx firebase-tools login
   npm run deploy:rules -- --project YOUR_PROJECT_ID
   ```

**2. A key for the Worker**, at <https://console.cloud.google.com/iam-admin/serviceaccounts>
1. In the same project, create a service account with only the role **Cloud Datastore User**.
2. Under **Keys**, add a JSON key. Keep the file outside this folder. It opens the whole database.

**3. Cloudflare**
1. In `wrangler.jsonc`, fill in `routes` with your domain (it must already be on your Cloudflare account).
2. Deploy, then add the two secrets:
   ```sh
   npx wrangler login
   npm run deploy
   npx wrangler secret put FIREBASE_SERVICE_ACCOUNT < /path/to/key.json
   openssl rand -hex 32          # copy the result
   npx wrangler secret put MCP_TOKEN   # paste it
   ```

**4. Payment details**: sign in at `/admin` and fill in the הגדרות tab.

**5. Canva** (optional): lets a design link on a beer become its label
1. At <https://www.canva.com/developers/apps>, press **Create an app** and make it **public**, but never submit it for review: a draft is enough for your own account. (Private apps need Canva Enterprise.)
2. Under **Outside Canva**, turn on **Canva REST APIs** with the scope `design:content` **Read**, and add the redirect URL `https://YOUR_DOMAIN/api/canva/callback`.
3. Under **Credentials**, copy the client ID and generate a secret. Store both:
   ```sh
   npx wrangler secret put CANVA_CLIENT_ID
   npx wrangler secret put CANVA_CLIENT_SECRET
   ```
4. In `/admin`, open הגדרות and press חיבור ל־Canva.

**6. Claude**
- **claude.ai**: Settings > Connectors > Add custom connector, with the URL `https://YOUR_DOMAIN/mcp/YOUR_TOKEN` and no sign-in. **That URL is a password**: anyone who has it can read customers' phone numbers and edit everything. To revoke it, set a new `MCP_TOKEN`.
- **Claude Code**: create `.env.secrets` (ignored by git) with the key on one line, then use `npm run -s brewery`:
  ```sh
  echo "FIREBASE_SERVICE_ACCOUNT='$(tr -d '\n' < /path/to/key.json)'" > .env.secrets
  ```

## Selling a batch

1. Add the beer in `/admin`, or ask Claude to.
2. For the label, paste the Canva design link under עיצוב. Its first page is copied to the site; press הבאת התווית מ־Canva after changing the design. A link set by Claude also needs that button. Without the Canva connection, export a picture 2700 pixels wide into `public/labels/`, run `npm run deploy`, and use `https://YOUR_DOMAIN/labels/<file>`. The whole label (180 × 65 mm, front in the middle) wraps the bottle on the order page at its real size; any other shape is used as the front, and the back is made from the beer's details.
3. Open the beer, press מכירה חדשה לבירה הזו, then switch on פתוחה להזמנות באתר.
4. When the money arrives in Bit or PayBox, match the order code and press שולם. Nothing does this automatically. Cancelling an unpaid order returns its bottles to stock.

## Development

Uses a local throwaway database. The emulators need Java 21+.

```sh
npm run emulators   # terminal 1
npm run dev:api     # terminal 2
npm run dev         # terminal 3, open http://localhost:5173
npm test            # with the emulators stopped
```
