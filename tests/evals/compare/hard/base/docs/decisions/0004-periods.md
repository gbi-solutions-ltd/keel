# 4. Periods and part periods

A subscription renews on the day of the month it started, its `anchorDay`. A month without that day
renews on its last day, and the month after goes back to the anchor. A subscription from 31 January
renews on 28 February, 31 March, 30 April. A yearly one from 29 February renews on 28 February until
the next leap year.

A period includes its start and not its end. Part of a period is charged by the day: the amount times
the days left, today included, over the days in the period, rounded to the nearest smallest unit.
