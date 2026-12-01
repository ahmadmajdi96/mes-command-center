ALTER POLICY "Authenticated can view profiles" ON public.profiles USING (
  id = (SELECT auth.uid()) OR (SELECT private.can_admin_users((SELECT auth.uid()))) OR (SELECT private.is_platform_admin((SELECT auth.uid())))
);
ALTER POLICY "Authenticated can view roles" ON public.user_roles USING (
  user_id = (SELECT auth.uid()) OR (SELECT private.can_admin_users((SELECT auth.uid()))) OR (SELECT private.is_platform_admin((SELECT auth.uid())))
);
ALTER POLICY "authenticated read roles" ON public.roles USING (
  (SELECT private.can_admin_users((SELECT auth.uid()))) OR (SELECT private.is_platform_admin((SELECT auth.uid())))
  OR key IN (SELECT g.role_key FROM public.user_role_grants g WHERE g.user_id = (SELECT auth.uid()) AND g.effective_from <= now() AND (g.effective_to IS NULL OR g.effective_to > now()))
);
ALTER POLICY "authenticated read role_permissions" ON public.role_permissions USING (
  (SELECT private.can_admin_users((SELECT auth.uid()))) OR (SELECT private.is_platform_admin((SELECT auth.uid())))
  OR role_key IN (SELECT g.role_key FROM public.user_role_grants g WHERE g.user_id = (SELECT auth.uid()) AND g.effective_from <= now() AND (g.effective_to IS NULL OR g.effective_to > now()))
);
ALTER POLICY "authenticated read permissions" ON public.permissions USING (
  (SELECT private.can_admin_users((SELECT auth.uid()))) OR (SELECT private.is_platform_admin((SELECT auth.uid())))
  OR key IN (SELECT rp.permission_key FROM public.role_permissions rp WHERE rp.role_key IN (SELECT g.role_key FROM public.user_role_grants g WHERE g.user_id = (SELECT auth.uid()) AND g.effective_from <= now() AND (g.effective_to IS NULL OR g.effective_to > now())))
);
ALTER POLICY "authenticated read organizations" ON public.organizations USING (
  (SELECT private.is_platform_admin((SELECT auth.uid())))
  OR id IN (SELECT o.organization_id FROM public.user_orgs((SELECT auth.uid())) o)
  OR EXISTS (SELECT 1 FROM public.user_role_grants g WHERE g.user_id = (SELECT auth.uid()) AND g.scope_kind = 'global' AND g.effective_from <= now() AND (g.effective_to IS NULL OR g.effective_to > now()))
);
ALTER POLICY "authenticated read sites" ON public.sites USING (
  (SELECT private.is_platform_admin((SELECT auth.uid())))
  OR organization_id IN (SELECT o.organization_id FROM public.user_orgs((SELECT auth.uid())) o)
  OR EXISTS (SELECT 1 FROM public.user_role_grants g WHERE g.user_id = (SELECT auth.uid()) AND g.scope_kind = 'global' AND g.effective_from <= now() AND (g.effective_to IS NULL OR g.effective_to > now()))
);
ALTER POLICY "authenticated read areas" ON public.areas USING (
  (SELECT private.is_platform_admin((SELECT auth.uid())))
  OR site_id IN (SELECT s.id FROM public.sites s)
);
