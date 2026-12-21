# Turn on email tickets (about 5 minutes)

You do this once, signed in to the Google account whose Gmail should send the tickets.

## 1. Make the ticket sheet
1. Go to **sheets.new** to create a new Google Sheet.
2. Name it **SA Moroccan Barber tickets**.

## 2. Add the script
1. In the sheet, open **Extensions → Apps Script**.
2. Delete everything in the editor and paste in the whole of **Code.gs**.
3. Click **Save** (the disk icon).

## 3. Allow it and send yourself a test ticket
1. In the function list at the top, choose **sendTestTicket**, then click **Run**.
2. Google asks for permission. Click **Review permissions**, choose your account, then **Advanced → Go to project (unsafe) → Allow**.
   The warning appears because you wrote the script yourself and Google hasn't reviewed it. It only lets the script send email from your Gmail and use this sheet.
3. Check your inbox: a sample ticket **SMB-TEST-0000** should arrive, and a **Tickets** tab appears in the sheet.

## 4. Put it online
1. Click **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**.
4. Click **Deploy** and copy the **Web app URL**. It starts with `https://script.google.com/macros/s/` and ends with `/exec`.
5. Send that URL to Claude.

## Good to know
- **Sender:** tickets are sent from your Gmail, with the name "SA Moroccan Barber". Clients who reply reach your Gmail.
- **Your copy:** you get a hidden copy of every ticket. To stop it, change `SEND_ME_A_COPY = true` to `false` in the script and deploy again (step 5 below).
- **Daily limit:** a free Gmail account can send to about 100 people a day. Your hidden copy counts, so that's about 50 bookings a day.
- **Ticket list:** every booking is a row in the **Tickets** tab. Change "Booked" in the Status column to "Done" or "Cancelled" as you go.
- **Changing the script later:** after editing, use **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. That keeps the same URL.
