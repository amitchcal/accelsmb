-- Opening a lab report needs the last four digits of the patient's number. This counts wrong tries on the report itself,
-- so that guessing stops after five in an hour. Existing files start at zero.
alter table customer_files
  add column wrong_tries integer not null default 0 check (wrong_tries >= 0),
  add column wrong_since timestamptz;
