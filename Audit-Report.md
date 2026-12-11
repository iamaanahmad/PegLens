Muse AI:
PegLens UI fixes checklist
Checked live on 10 Dec 2026 at peglense.vercel.app, desktop width, no wallet connected. Core flows work. These 7 fixes are what stands between the current build and a clean demo recording. File names verified against the public repo on 10 Dec evening.
Fix first, before recording
1. Auto-run the default calculation on page load
File: app/page.tsx
The page loads with no result until "Find my max size" is clicked, and the reference panel says "not loaded". First screen looks like a failed load. Run the default $2,000 at 0.5% calculation automatically on mount.
2. Mode switch must keep the amount and clear the old run
Files: app/page.tsx, components/ExecutePanel.tsx
Switching to Check premium reset the size to $1,000 and left an Execute panel saying "Executes the qualifying size of $0, not the full $1,000 budget". Preserve the entered amount across mode switches and clear the previous run result when the mode changes.
3. Dim or clear stale results while a new quote loads
File: app/page.tsx
After changing inputs, the heading updates at once but the body still shows the previous run until the new quote arrives. While it says "Checking live quotes", dim or clear the old result so the screen never shows numbers from the last run as if they were current.
4. Explain the ladder prices, or re-quote sizes consistently
File: components/SizingLadder.tsx
$2,000 showed cheaper than $1,000 ($724.7261 vs $724.8407) and price impact read 0.0000% on the largest size. It is probably route variance between separate quotes, but on camera it reads as a bug. Add a short note that effective prices come from live Jupiter routes and can vary between quotes, or re-quote all ladder sizes from one consistent set.
5. Make it one screen, and check 390px width
Files: app/page.tsx, app/globals.css
At desktop width the panels run to about three screens. Add a compact summary or sticky result at the top so the answer is visible without scrolling. The six-column ladder was not verified at 390px mobile width and will likely be cramped, so check it there and collapse or scroll it if needed.
Two smaller fixes
6. Say "no split needed" when the full budget qualifies
File: components/SizingLadder.tsx
When the full budget qualifies, the Split plan section vanishes entirely. Show a one-line note instead, so the section does not look broken.
7. Last-close fallback for the underlying price
File: components/ReferencePanel.tsx
While the market is closed, the secondary underlying price just says not available. Show the last close with its timestamp instead, so the panel is never empty.
Tonight: the $10 test swap
Do this after the fixes, or before recording, whichever comes first. Market opens 20:00 IST tonight.
Fresh Phantom wallet, only for this test. Fund it with $10 USDC plus about 0.05 SOL for fees. Never test from the main wallet.
In the app, verify the SPYx mint first: XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W. Never trust the ticker alone.
Budget $10, max premium 1%. The $100 quote came back near +0.66%, so 0.5% may not qualify at all.
Check the quote before approving: at a $725.78 reference, $10 should give about 0.0137 SPYx. Check slippage, the Jupiter program address, and that the output token is SPYx. If anything looks wrong, reject it in Phantom.
Approve, then check the signature on Solscan and confirm the SPYx balance arrived. Save the signature. That is the proof for the demo.
Total cost is about $10 USDC plus a few cents in fees.
Demo recording, max 3 minutes
Record the ladder after 20:00 IST with live market numbers. Do not execute $2,000 on camera. Record the $2,000 ladder, then cut to the proved $10 swap.
0 to 20s: the question. How much of my $2,000 budget can I spend on SPYx while staying within my premium limit?
20 to 60s: the ladder live. Reference price with timestamp, qualifying sizes, split plan.
60 to 90s: risk panel and reverse mode. Liquidity, pool age, holders, last trade, then enter a size and show the premium it gives back.
90 to 120s: the proved $10 swap. Solscan page with the signature and the SPYx balance in the wallet. Do not re-run a swap live, just show the proof.
120 to 180s: refresh and the in-app alert firing, then close on one line: the app answers the sizing question before you swap.
Never show a seed phrase or private key on screen, and never show the main wallet balance.
Dates
Feature freeze: 12 Dec 2026
Submission closes: 15 Dec 2026, 23:59 UTC (16 Dec 05:29 IST)
Repo: https://github.com/iamaanahmad/PegLens (public, verified signed-out 10 Dec)
Live: https://peglense.vercel.app

___

ChatGPT:
I reviewed the live PegLens app on desktop and at 390 px, tested both quote modes, and checked the relevant code in the GitHub repo.

The core flow works. I’d keep the dark dashboard and spend the remaining time on quote clarity and trade safeguards. In my live SPYx test, 2,000 USDC at a 0.50% limit returned a full-order premium of +0.646%, with no tested size qualifying. At 500 USDC and a 1.00% limit, the full order qualified at +0.642%. That gives you a real pass/fail story for the hackathon demo.
Priority	Finding	What I’d change
Fix before submission	Editing inputs makes an old quote look current. I changed the budget from 2,000 to 500 USDC and the limit from 0.50% to 1.00%. The old result stayed visible under the new 1.00% heading, while the execution panel picked up the new budget.	Bind every displayed result and action to the inputs used to generate the quote. After an edit, show “Inputs changed · Recheck quotes” and disable swap and alert creation until the new result arrives. Quote and result code
Fix before enabling swaps	The quote can pass your premium limit while the permitted fill exceeds it. The code rechecks the expected output, then uses a separate slippage allowance derived from the same premium limit.	Validate the swap’s minimum output against the premium cap and show both the estimated and worst allowed premium before wallet approval. I reviewed the code path and tested live quotes. The signed swap flow remains unverified. Execution code developers.jup.ag
Improve the first impression	The result buries the numbers that explain the decision. The full-order premium sits in the table, the benchmark is explained farther down, and the wallet button competes with the quote action.	Lead with “No tested size met your 0.50% limit”, then “Full order · +0.646% vs CoinGecko’s tokenized-market price.” Show the benchmark and its age in the result card. Move wallet connection next to the swap action and replace “Buy $0” and “Swap $0” with “Watch this order” when no size qualifies.
Fix mobile readability	At 390 px, the Qualifies column sits offscreen, and Effective price and All-in / share repeat the same number.	On mobile, show Size · Premium · Result by default. Put effective price, impact and fees in expandable row details.


One product wording change matters for judging. The current implementation sizes orders against CoinGecko’s tokenized-market benchmark. The underlying stock quote is unavailable in the app. Put that distinction beside the premium input and in the demo pitch. Also use “Largest verified size” because Jupiter routes can vary by order size, and the search checks a finite set of quotes. S