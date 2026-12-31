<p align="center">
  <img src="docs/images/banner.svg" alt="Cypress Woods Pickleball: who's in, who's playing, and the score" width="100%">
</p>

<p align="center">
  <a href="https://cypresswoodspickleball.kevinmccreary6.workers.dev"><b>🎾 Open the app</b></a> &nbsp;·&nbsp;
  <a href="#-how-it-works"><b>📖 How it works</b></a> &nbsp;·&nbsp;
  <a href="#connect-your-ai-helper"><b>🔌 Connect your AI</b></a> &nbsp;·&nbsp;
  <a href="#-change-something"><b>🪄 Change something</b></a> &nbsp;·&nbsp;
  <a href="https://cypresswoodspickleball-preview.kevinmccreary6.workers.dev"><b>🧪 Open the preview</b></a> &nbsp;·&nbsp;
  <a href="#-undo-a-change"><b>⏪ Undo a change</b></a>
</p>

<p align="center">
  <a href="https://github.com/kevinmccreary6-hash/pickleball-score-sheet-fresh/actions/workflows/publish.yml?query=branch%3Amain"><img src="https://github.com/kevinmccreary6-hash/pickleball-score-sheet-fresh/actions/workflows/publish.yml/badge.svg?branch=main&event=push" alt="Whether the last publish to the live site worked"></a>
</p>

The app our pickleball teams use to see who can play each week, set the pairs, keep score at the courts and look back at past matches. It works on any phone, and everyone shares one passcode.

| Teams | Who can play | The pairs | The score |
|:---:|:---:|:---:|:---:|
| <img src="docs/images/teams.png" width="200" alt="The list of teams"> | <img src="docs/images/availability.png" width="200" alt="Each player's yes, no or maybe for every week"> | <img src="docs/images/lineup.png" width="200" alt="Choosing three pairs for each side"> | <img src="docs/images/scores.png" width="200" alt="Typing in the scores for each game"> |

<p align="center"><sub>The players in these pictures are made up.</sub></p>

**Two extras, at the very bottom of the app:**

| Add to home screen | Share an idea |
|:---:|:---:|
| <img src="docs/images/home-screen.png" width="200" alt="Steps for putting the app on an iPhone or Android home screen"> | <img src="docs/images/ideas.png" width="200" alt="The box for sharing an idea, with the list of ideas so far"> |
| Short steps for putting the app on an iPhone or Android phone, so it opens with one tap. | Anyone can suggest an improvement. Type the idea and your name, and it joins a list that everyone with the club passcode can see. |

Sharing an idea doesn't send anyone an alert, so look at the list now and then. A good one can go straight to your AI helper.

## 📖 How it works

New to GitHub? Start here, and the rest of the page will make sense afterwards.

### The big idea

The app is made of files, and this page is where the official copy of those files lives. **You never experiment on the official copy.** You try a change on a separate copy, check it, and only then make it official. The club's site follows the official copy by itself.

### GitHub or Cloudflare: where things happen

Think of **GitHub as the workshop** and **Cloudflare as the court**. Changes are made and approved in the workshop. The club plays on the court.

| 🐙 In GitHub (this site) | ☁️ In Cloudflare |
|---|---|
| The app's files, and every past version of them | The live site the club opens |
| Branches and pull requests | The preview site you try changes on |
| The automatic checks | The club's players, scores and saved matches |
| The **Merge** and **Revert** buttons | The club's passcode, stored scrambled |

**GitHub sends the app's files to Cloudflare by itself,** at two moments: to the *preview* when a pull request changes the app, and to the *live site* after you merge. Nothing comes back the other way: the app never saves players or scores to GitHub.

**You do your part in GitHub.** You normally never need to open Cloudflare.

### From idea to live site

Purple steps happen in GitHub. Orange steps happen in Cloudflare.

```mermaid
flowchart TD
    A["💬 You describe a change<br/>to your AI helper"] --> safe
    subgraph safe ["🔒 SAFE: the club sees nothing yet"]
        B["🌿 BRANCH<br/>in GitHub<br/>The AI edits a separate copy"] --> C["📬 PULL REQUEST<br/>in GitHub<br/>Can this become official?"]
        C --> D["🤖 CHECKS<br/>in GitHub<br/>A robot tests the app"]
        D -->|"sent automatically"| E["🧪 PREVIEW<br/>in Cloudflare<br/>You try it on your phone"]
        E -->|"Not quite right"| B
    end
    safe -->|"Looks good"| live
    subgraph live ["🎾 LIVE: the club gets it"]
        F["✅ MERGE<br/>in GitHub<br/>You press the button"] --> G["⭐ MAIN<br/>in GitHub<br/>The official copy is updated"]
        G -->|"sent automatically"| H["🚀 LIVE SITE<br/>in Cloudflare<br/>The club has the change"]
    end
    classDef github fill:#ece6fb,stroke:#6e40c9,color:#1f1235
    classDef cloudflare fill:#ffe3c7,stroke:#c2570c,color:#3b1a00
    class B,C,D,F,G github
    class E,H cloudflare
    style safe fill:#e9f3ee,stroke:#155b43,color:#17231e
    style live fill:#fff9e8,stroke:#8a5a00,color:#17231e
```

**Merge is the only big button.** Before you press it, nothing you or the AI does in a pull request can affect the club. After you press it, the live site changes within minutes.

### The words, and why each step is there

| Word | What it means, and why it's there |
|---|---|
| **Repository** ("repo")<br><i>GitHub</i> | The project's folder, with its whole history. You're looking at it.<br>**Why:** One place for everything, so nobody wonders which file is newest. |
| **Main**<br><i>GitHub</i> | The official copy of the files.<br>**Why:** The live site always matches it. |
| **Branch**<br><i>GitHub</i> | A separate copy for trying one change.<br>**Why:** If it goes wrong, the official copy is untouched. |
| **Commit**<br><i>GitHub</i> | A saved step, with a note saying what changed.<br>**Why:** You can see who changed what, and go back. |
| **Pull request** ("PR")<br><i>GitHub</i> | A request to add a branch's changes to main. It has its own page, with the changes and a place to talk about them.<br>**Why:** You get to look before you say yes. |
| **Checks**<br><i>GitHub</i> | Automatic tests. A robot signs in, adds a player, enters scores and makes sure nothing is lost. Green means they passed, red means something broke.<br>**Why:** They catch mistakes you might not notice. |
| **Preview**<br><i>Cloudflare</i> | A practice site with the change on it and made-up players.<br>**Why:** You try the real thing without risking the club's lists. |
| **Merge**<br><i>GitHub</i> | Your yes. The branch's changes become part of main.<br>**Why:** Nothing goes live until a person decides. |
| **Publish** (or "deploy")<br><i>GitHub to Cloudflare</i> | Copying main to the live site. It starts by itself after a merge.<br>**Why:** Merging is the last thing you have to do. |
| **Revert**<br><i>GitHub</i> | A new change that undoes an old one.<br>**Why:** Every merge has a way back. |

### What goes live, and when

| If you… | Does the club's site change? |
|---|---|
| Ask an AI for a change, or open a pull request | **No.** It only shows on the preview. |
| Close a pull request without merging it | **No.** The change is dropped. |
| Merge a change to the app | **Yes**, within minutes. |
| Edit an app file on GitHub and commit it straight to `main` | **Yes**, within minutes, and **nobody gets to try it on the preview first**. Choose the pull request option instead. |
| Merge a change to this page or other notes | **No.** They aren't part of the app. |

If the checks fail after a merge, the site stays as it was. Ask your AI helper to look at the failed check.

**The club's players, scores and saved matches stay put.** They're in the private database on Cloudflare. Merging or undoing a change swaps the app around them, like changing the scoreboard and not the score.

## 🪄 Change something

You don't need to write code. Tell an AI helper what you want in plain words, try it on the preview, and press **Merge** if you like it.

> [!IMPORTANT]
> **Make changes here in GitHub, not in Cloudflare,** and change the app's newest version instead of uploading a copy you saved earlier. An older copy of the page would undo everything added since, and once it's on `main` it goes live.

### Connect your AI helper

Any of these works, and you only connect it once. First [sign in to GitHub](https://github.com/login) with the account that owns this page, then open the helper you use.

<details>
<summary><b>GitHub Copilot</b>: nothing to install, works right here</summary>

<br>

**Connect it once**

1. Go to [github.com/copilot](https://github.com/copilot). If it offers you a plan, the free one is enough to start.
2. Open the [**Agents** tab](https://github.com/kevinmccreary6-hash/pickleball-score-sheet-fresh/agents) at the top of this page. There's nothing else to connect, because Copilot is part of GitHub.

If it says you need a paid plan, or there's no Agents tab, look in your [Copilot settings](https://github.com/settings/copilot) or use Claude below.

**Make a change**

1. In the **Agents** tab, check that this repository is chosen.
2. Say what you want, and end with **"Open a pull request."** Copilot only opens one if you ask.
3. When it's done, open its [pull request](https://github.com/kevinmccreary6-hash/pickleball-score-sheet-fresh/pulls) and press **Approve and run workflows** near the bottom. That starts the checks and puts the change on the preview.
4. Want something different? Write a comment on the pull request that starts with `@copilot`.
5. If the pull request says it's a draft, press **Ready for review** before you merge.

It reads this project's instructions by itself. [GitHub's guide](https://docs.github.com/en/copilot/how-tos/copilot-on-github/use-copilot-agents/kick-off-a-task)

</details>

<details>
<summary><b>Claude</b>: on the web or your phone, with a paid plan or a trial of one</summary>

<br>

**Connect it once**

1. Go to [claude.ai/code](https://claude.ai/code) on a computer and sign in to Claude.
2. When it asks for GitHub, continue and approve the request.
3. If it asks to install the **Claude GitHub App**, choose your account, then **Only select repositories**, then **pickleball-score-sheet-fresh**. If it doesn't ask, [install it here](https://github.com/apps/claude/installations/new). Claude needs it if this repository is ever made private.

**Make a change**

1. At [claude.ai/code](https://claude.ai/code), or in the Code tab of the Claude phone app, choose **pickleball-score-sheet-fresh** under the message box.
2. Say what you want. When it's done, press **Create PR** if it hasn't opened a pull request already.
3. Want something different? Keep chatting in the same place.

It reads this project's instructions by itself. [Claude's guide](https://code.claude.com/docs/en/web-quickstart)

</details>

<details>
<summary><b>Microsoft Copilot</b>: in the desktop app, if yours has a Code tab</summary>

<br>

Copilot Code is new and still reaching people. It needs Microsoft 365 Premium or Pro. If you don't see a **Code** tab, use GitHub Copilot above.

**Connect it once**

1. Open the Microsoft Copilot app on your computer, sign in, and choose **Code** on the left. The first time on Windows, it downloads a few extra things.
2. Open the menu above the message box and connect GitHub.
3. Sign in to GitHub and approve the request.
4. Choose **pickleball-score-sheet-fresh**. Copilot makes its own working copy on your computer.

**Make a change**

1. Start your message with **"Read CLAUDE.md first and follow it."** Then say what you want, and end with **"Open a pull request."**
2. Want something different? Keep chatting in the same place.
3. Its pull requests start as drafts, so press **Ready for review** before you merge.

[Microsoft's guide](https://support.microsoft.com/en-us/microsoft-365-copilot/copilot-code-work-with-github)

</details>

<details>
<summary><b>By hand</b>: for fixing a word or two</summary>

<br>

1. Open [the app's page in the editor](https://github.com/kevinmccreary6-hash/pickleball-score-sheet-fresh/edit/main/cloudflare/static/public/index.html). The whole app is in this one file.
2. Make your edit and press **Commit changes**.
3. Choose **Create a new branch and start a pull request**. The other choice, committing directly to `main`, goes live without a preview.

Change only the bit you need. Pasting in a whole older copy would undo newer fixes.

</details>

**Check that it's connected.** Send this first. It changes nothing:

```text
Read CLAUDE.md and tell me in plain words what this app does and how I change it. Don't change anything.
```

If the answer talks about pickleball teams and a preview site, you're ready.

### Try it, then say yes

1. Wait for the green ticks on the pull request. That takes a few minutes.
2. Open the [preview](https://cypresswoodspickleball-preview.kevinmccreary6.workers.dev) on your phone. The brown bar at the bottom says which change you're looking at.
3. Tap anything you like. The players are made up, and nothing you do there touches the club's lists.
4. Happy? Press **Merge pull request**. The [live app](https://cypresswoodspickleball.kevinmccreary6.workers.dev) updates within minutes.

The preview has its own passcode, which isn't written here. Ask the friend who helped set this up.

### Ideas to start with

Copy one into your helper, or press the link to open it in Claude with everything filled in.

| Idea | What to say | |
|---|---|---|
| 🙋 Who's in this week | At the top of the Team screen, show who said yes, no and maybe for the next match, and how many more players we need. | [Start in Claude](https://claude.ai/code?prompt=At%20the%20top%20of%20the%20Team%20screen%2C%20show%20who%20said%20yes%2C%20no%20and%20maybe%20for%20the%20next%20match%2C%20and%20how%20many%20more%20players%20we%20need.%20Read%20CLAUDE.md%20first.%20Open%20a%20pull%20request%2C%20then%20tell%20me%20what%20to%20try%20on%20the%20preview.%20Don%27t%20merge%20it.&repositories=kevinmccreary6-hash/pickleball-score-sheet-fresh) |
| 📣 Share the result | After a match is saved, add a button that makes a short text summary of the result that I can paste into our group chat. | [Start in Claude](https://claude.ai/code?prompt=After%20a%20match%20is%20saved%2C%20add%20a%20button%20that%20makes%20a%20short%20text%20summary%20of%20the%20result%20that%20I%20can%20paste%20into%20our%20group%20chat.%20Read%20CLAUDE.md%20first.%20Open%20a%20pull%20request%2C%20then%20tell%20me%20what%20to%20try%20on%20the%20preview.%20Don%27t%20merge%20it.&repositories=kevinmccreary6-hash/pickleball-score-sheet-fresh) |
| 📊 Season stats | On the Saved screen, show each player's games played and games won this season. | [Start in Claude](https://claude.ai/code?prompt=On%20the%20Saved%20screen%2C%20show%20each%20player%27s%20games%20played%20and%20games%20won%20this%20season.%20Read%20CLAUDE.md%20first.%20Open%20a%20pull%20request%2C%20then%20tell%20me%20what%20to%20try%20on%20the%20preview.%20Don%27t%20merge%20it.&repositories=kevinmccreary6-hash/pickleball-score-sheet-fresh) |
| 🎨 A small tweak | Make the team names bigger on the first screen. | [Start in Claude](https://claude.ai/code?prompt=Make%20the%20team%20names%20bigger%20on%20the%20first%20screen.%20Read%20CLAUDE.md%20first.%20Open%20a%20pull%20request%2C%20then%20tell%20me%20what%20to%20try%20on%20the%20preview.%20Don%27t%20merge%20it.&repositories=kevinmccreary6-hash/pickleball-score-sheet-fresh) |

Not ready to build it? Save it under **Share an idea** at the bottom of the app, or [write it down on GitHub](https://github.com/kevinmccreary6-hash/pickleball-score-sheet-fresh/issues/new?template=idea.yml), where it's called an **issue**.

**Good requests** name the screen, say what you want to see, and mention your phone if it looks wrong there.

## ⏪ Undo a change

**Not merged yet?** There's nothing to undo. Press **Close pull request** at the bottom of its page.

**Already merged?** You **revert** it, which makes a new pull request that does the opposite:

1. Open the [list of merged changes](https://github.com/kevinmccreary6-hash/pickleball-score-sheet-fresh/pulls?q=is%3Apr+is%3Amerged) and choose the one you don't want.
2. Press **Revert** near the bottom, then **Create pull request**.
3. Merge that one. If the change was to the app, the live site goes back within minutes.

Undoing a change to the app doesn't remove players, scores or saved matches.

## 🛟 Three things to be careful with

- **Never delete `cypresswoodspickleball-static` in Cloudflare.** It looks like a spare copy, but the live app loads its page from it.
- **Keep real people out of this repository.** No names, phone numbers, emails or passcodes, including in screenshots.
- **For an extra copy of the club's lists,** press **Export Backup** on the app's first screen. Keep the file somewhere private.

## 🗂️ What's in here

- [`cloudflare/static/public/index.html`](cloudflare/static/public/index.html): the whole app, everything you see and tap
- [`cloudflare/api/`](cloudflare/api): The part that checks the passcode and saves the data
- [`cloudflare/checks/`](cloudflare/checks): A robot that uses the app like a club member before each change goes live
- [`CLAUDE.md`](CLAUDE.md): Instructions the AI helpers follow
- [`docs/`](docs): The pictures on this page
- [`cloudflare/README.md`](cloudflare/README.md): Hosting details

The players, scores and passcode aren't in here. They live in a private database on Cloudflare.
