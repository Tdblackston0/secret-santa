# Blackston Secret Santa: organizer setup

Only the organizer does this. Use a personal Google account.

## 1. Google Sheet (about 8 minutes)

1. Go to [sheets.new](https://sheets.new) and name it "Blackston Secret Santa".
2. Choose **Extensions > Apps Script**. Delete the sample code, paste in all of `Code.gs`, and save.
3. Pick `setup` in the function menu and click **Run**. Approve the permissions. Google may warn that the app isn't verified, because you just added it: choose **Advanced**, then continue to your project.
4. Go back to the Sheet. There's a new **People** tab with everyone's name. In column B, type each person's birthday as 4 digits, month then day. June 3 is `0603`.
5. In Apps Script, click **Deploy > New deployment** and choose **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone** (not "Anyone with Google account")
6. Copy the web app URL. It ends in `/exec`.

## 2. GitHub (about 5 minutes)

1. Open `index.html` in a text editor. Near the top, paste the URL between the quotes in `SCRIPT_URL = ""`.
2. On GitHub, create a **public** repo named `secret-santa` and upload only `index.html`.
3. Go to **Settings > Pages**. Choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
4. After a minute or two, the site is at https://tdblackston0.github.io/secret-santa/

Add a test item as yourself before you share the link.

## Good to know

- **Change a passcode:** type a new 4-digit one in column B. It works right away.
- **Same birthday:** if two people share a passcode, the page asks which one they are.
- **Add a person:** add a row in the Sheet with their name and passcode.
- **Item names:** paste a link with no name and the page tries to fill one in. Some stores block this, so people may have to type it.
- **Clear a list:** empty that person's cell in column C.
- **Privacy:** nobody can see or change anything without a passcode. Birthdays are easy for family to guess, though, so this runs on trust. Don't put passcodes in `index.html`, because that file is public.
- **"Too many wrong passcodes":** after 25 wrong tries, the page pauses for everyone for 10 minutes.
- **If you change `Code.gs`:** use **Deploy > Manage deployments > Edit > New version** to keep the same URL.
