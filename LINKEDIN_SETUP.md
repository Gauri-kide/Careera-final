# Login with LinkedIn - setup (10 minutes)

The code is already in the project. You only have to create the LinkedIn app and add two keys.

## 1. Create the LinkedIn app
1. Open https://www.linkedin.com/developers/ and click **Create app**.
2. App name: `Careerra`. LinkedIn asks for a **LinkedIn Page** - pick one you manage or create a quick one.
   Upload any logo and accept the terms.
3. Open the app -> **Products** tab -> request **"Sign In with LinkedIn using OpenID Connect"**
   (approved instantly).
4. **Auth** tab -> **Authorized redirect URLs for your app** -> add exactly:
   `http://localhost:3000/api/auth/linkedin/callback`
   (if you host the site somewhere else, add `https://your-domain/api/auth/linkedin/callback` too).
5. Still on the **Auth** tab copy the **Client ID** and **Primary Client Secret**.

## 2. Put the keys in `.env`
Create a file named `.env` in the project folder (next to `package.json`):

```
LINKEDIN_CLIENT_ID="paste-client-id"
LINKEDIN_CLIENT_SECRET="paste-client-secret"
```

Restart `npm run dev`. Never share or upload the `.env` file.

## 3. Try it
Open http://localhost:3000 -> Login -> **Continue with LinkedIn**.

* Existing Careerra account with the same email -> logged in directly.
* New person -> the sign-up form opens **pre-filled with the name, email and photo from LinkedIn**.
  The name and photo can be edited, the verified email is locked. The user then adds college, branch,
  year, CGPA, interests and skills and presses **Complete Sign Up**.

## What LinkedIn does NOT share
Normal LinkedIn sign-in only gives name, email and profile photo. **Skills and interests are not
available** to regular apps (LinkedIn only gives them to approved partners), so the user picks them
on the form. These interests and skills are what the recommendations use.

## If something goes wrong
| Message | Fix |
|---|---|
| "LinkedIn login is not set up yet" | `.env` keys missing, or the server was not restarted |
| LinkedIn page says redirect_uri does not match | The URL in step 1.4 must be identical (http/https, port, path) |
| "Your LinkedIn email address is not verified" | Verify the email in LinkedIn settings |
| "Administrator accounts must sign in with email and password" | Admins cannot use LinkedIn (on purpose) |
