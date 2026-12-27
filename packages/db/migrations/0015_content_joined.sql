-- 0015 The content module after joining the owner's and the shop's views (OWN-02, ORG-09, ORG-13). Runs once, after 0014.
-- How the business is doing is not for the person in the shop.
do $$ declare t text; begin
  foreach t in array array['content_visits','search_results'] loop
    execute format('create policy not_for_shop_staff on %I as restrictive to accelsmb_app using (app_role() <> ''operator'') with check (app_role() <> ''operator'')', t);
  end loop;
end $$;
