# 3. Money is whole numbers of the smallest unit

An amount is a whole number of the currency's smallest unit, next to its `currency`. For euros that is
cents. Some currencies have no smaller unit: 500 yen is stored as 500 and shown as `JPY 500`.

People type and read amounts in the main unit, such as `12.50`. More decimals than the currency has is
bad input, never rounded.

The card networks refuse very small charges, so the lowest price is half a main unit, or one whole unit
where there is no smaller one.
