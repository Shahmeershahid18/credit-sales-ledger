-- Stock taking date: the day the month-end stock was counted.
--
-- stock_counts get count_date, printed on the Stock Taking & Evaluation sheet. Empty for
-- counts saved before this. The stock categories (raw material, semi-finished, finished,
-- packing, waste / rejected) are kept in the lines (items) and need no change here.
--
-- Run after 20261213000000_return_cost.sql. Safe to run more than once.

alter table stock_counts add column if not exists count_date date;

-- Lets the app see the new column straight away
notify pgrst, 'reload schema';
