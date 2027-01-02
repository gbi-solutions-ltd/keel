# 2. An issued invoice does not change

Once an invoice is `open` its lines and total are a legal document. Its `status` may move on, nothing
else. What a customer should not have to pay is taken off with a credit, a row of its own, and never
by editing the invoice. What is still owed is the total, less its credits, less its payments. An
invoice with nothing left to pay is `paid`.

A `draft` or `void` invoice owes nothing, so it can be neither paid nor credited.
