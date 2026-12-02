import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CircleDashed,
  Clock,
  Copy,
  Download,
  FileUp,
  Globe,
  GripVertical,
  Heart,
  Home,
  Images,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ScrollText,
  Search,
  Settings,
  Shield,
  Tags,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { type ChangeEvent, type DragEvent, type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  batchDeleteSites,
  batchUpdateSiteTags,
  createSite,
  createTag,
  deleteSite,
  deleteTag,
  duplicateSite,
  exportConfig,
  fetchWebsiteIcon,
  getAdminSession,
  getRestoreStatus,
  importConfig,
  isUnauthorizedError,
  listAdminSites,
  listTags,
  loginAdmin,
  logoutAdmin,
  restoreAdminPassword,
  setDefaultTag,
  UnauthorizedError,
  updateSite,
  updateSiteOrder,
  updateTag,
  updateTagOrder,
  uploadIcon
} from './api';
import { AccountsPanel } from './AccountsPanel';
import { AuditPanel } from './AuditPanel';
import { fetchAndUploadBrowserIcon } from './browserIcon';
import { CronPanel } from './CronPanel';
import { IconPickerDialog, SiteIconPreview } from './IconPickerDialog';
import { PreferenceControls, usePreferences } from './preferences';
import { SiteSortPanel } from './SiteSortPanel';
import { VersionBadge } from './version';
import type { AdminAccount, IconLibraryItem, IconResp, ImportReport, OrderItem, Site, SiteSaveReq, Tag, TagSaveReq } from './types';

type AdminTab = 'sites' | 'tags' | 'io' | 'cron' | 'audit' | 'password';
type ExportMode = 'all' | 'sites' | 'tags';
type FavoriteFilter = 'all' | 'favorites';

type ConfirmRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  action: () => void;
};

const emptySiteForm: SiteSaveReq = {
  title: '',
  description: '',
  default_url: '',
  lan_url: '',
  open_method: 'new_window',
  icon_type: 'text',
  icon_value: '',
  background_color: '',
  only_name: false,
  is_enabled: true,
  is_favorite: false,
  sort_order: 0,
  tag_ids: []
};

const emptyTagForm: TagSaveReq = {
  name: '',
  icon: '',
  color: '#6366f1',
  sort_order: 0,
  is_enabled: true
};

export function AdminApp({ onNavigate }: { onNavigate?: (path: string) => void } = {}) {
  const { t } = usePreferences();
  const [checking, setChecking] = useState(true);
  const [sessionCheckError, setSessionCheckError] = useState(false);
  const [sessionCheckAttempt, setSessionCheckAttempt] = useState(0);
  const [authenticated, setAuthenticated] = useState(false);
  const [restoreMode, setRestoreMode] = useState(false);
  const [username, setUsername] = useState('admin');
  const [user, setUser] = useState<AdminAccount | null>(null);
  const isAdmin = user?.role === 'admin';
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthUsername, setReauthUsername] = useState('admin');
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthError, setReauthError] = useState('');
  const [reauthenticating, setReauthenticating] = useState(false);
  const [reauthVersion, setReauthVersion] = useState(0);
  const [tab, setTab] = useState<AdminTab>('sites');
  const [adminSearch, setAdminSearch] = useState('');
  const [siteTagFilterId, setSiteTagFilterId] = useState('all');
  const [siteFavoriteFilter, setSiteFavoriteFilter] = useState<FavoriteFilter>('all');
  const [sites, setSites] = useState<Site[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [selectedSiteIds, setSelectedSiteIds] = useState<string[]>([]);
  const [batchTagIds, setBatchTagIds] = useState<string[]>([]);
  const [exportMode, setExportMode] = useState<ExportMode>('all');
  const [exportSiteIds, setExportSiteIds] = useState<string[]>([]);
  const [exportTagIds, setExportTagIds] = useState<string[]>([]);
  const [exportIncludeSafeKeep, setExportIncludeSafeKeep] = useState(true);
  const [siteDraft, setSiteDraft] = useState<SiteSaveReq>(emptySiteForm);
  const [editingSiteId, setEditingSiteId] = useState('');
  const [sitePanelOpen, setSitePanelOpen] = useState(false);
  const [savingSite, setSavingSite] = useState(false);
  const [duplicatingSiteId, setDuplicatingSiteId] = useState('');
  const [iconFetching, setIconFetching] = useState(false);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState<TagSaveReq>(emptyTagForm);
  const [editingTagId, setEditingTagId] = useState('');
  const [tagPanelOpen, setTagPanelOpen] = useState(false);
  const [savingTag, setSavingTag] = useState(false);
  const [restoringPassword, setRestoringPassword] = useState(false);
  const savingSiteRef = useRef(false);
  const duplicatingSiteRef = useRef(false);
  const savingTagRef = useRef(false);
  const loggingInRef = useRef(false);
  const reauthOpenRef = useRef(false);
  const reauthenticatingRef = useRef(false);
  const lastSessionCheckRef = useRef(0);
  const restoringPasswordRef = useRef(false);
  const [siteOrder, setSiteOrder] = useState<Record<string, number>>({});
  const [tagOrder, setTagOrder] = useState<Record<string, number>>({});
  const [draggingSiteId, setDraggingSiteId] = useState('');
  const [draggingTagId, setDraggingTagId] = useState('');
  const [siteDropTarget, setSiteDropTarget] = useState<{ id: string; position: 'before' | 'after' } | null>(null);
  const [tagDropTarget, setTagDropTarget] = useState<{ id: string; position: 'before' | 'after' } | null>(null);
  const [siteSortMode, setSiteSortMode] = useState(false);
  const [savingSiteOrder, setSavingSiteOrder] = useState(false);
  const [siteSelectionMode, setSiteSelectionMode] = useState(false);
  const [mobileSiteSortMode, setMobileSiteSortMode] = useState(false);
  const [mobileTagSortMode, setMobileTagSortMode] = useState(false);
  const [mobileBatchTagsOpen, setMobileBatchTagsOpen] = useState(false);
  const [mobileAdminMenuOpen, setMobileAdminMenuOpen] = useState(false);
  const [mobileSiteActionsOpen, setMobileSiteActionsOpen] = useState(false);
  const [mobileTagActionsOpen, setMobileTagActionsOpen] = useState(false);
  const [importReport, setImportReport] = useState<ImportReport | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [restoreForm, setRestoreForm] = useState({ token: '', next: '', confirm: '' });
  const [restoreNotice, setRestoreNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function checkSession() {
      setChecking(true);
      setSessionCheckError(false);
      try {
        const restoreStatus = await getRestoreStatus();
        if (!cancelled && restoreStatus.enabled && restoreStatus.mode === 'admin-password') {
          setRestoreMode(true);
          setAuthenticated(false);
          setChecking(false);
          return;
        }
      } catch {
        if (!cancelled) {
          setRestoreMode(false);
        }
      }

      try {
        const session = await getAdminSession();
        if (!cancelled) {
          setUser(session.user || null);
          setUsername(session.user?.username || 'admin');
          setAuthenticated(true);
        }
      } catch (error) {
        if (!cancelled) {
          setAuthenticated(false);
          if (!isUnauthorizedError(error)) {
            setSessionCheckError(true);
          }
        }
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    }
    checkSession();
    return () => {
      cancelled = true;
    };
  }, [sessionCheckAttempt]);

  useEffect(() => {
    if (!authenticated) {
      return;
    }
    refreshData();
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated || restoreMode) {
      return;
    }
    lastSessionCheckRef.current = Date.now();

    async function verifyActiveSession() {
      if (reauthOpenRef.current) {
        return;
      }
      const now = Date.now();
      if (now - lastSessionCheckRef.current < 15_000) {
        return;
      }
      lastSessionCheckRef.current = now;
      try {
        const session = await getAdminSession();
        if (session.user) {
          setUser(session.user);
          setUsername(session.user.username);
        }
      } catch (error) {
        handleAdminError(error);
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void verifyActiveSession();
      }
    }

    window.addEventListener('focus', verifyActiveSession);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', verifyActiveSession);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [authenticated, restoreMode]);

  useEffect(() => {
    if (user?.role !== 'viewer') return;
    setSitePanelOpen(false);
    setTagPanelOpen(false);
    setIconPickerOpen(false);
    setConfirmRequest(null);
    setSiteDraft(emptySiteForm);
    setSelectedSiteIds([]);
    setImportReport(null);
    setTab((current) => current === 'io' ? 'sites' : current);
  }, [user?.role]);

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = window.setTimeout(() => setNotice(''), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    setMobileBatchTagsOpen(false);
    setMobileAdminMenuOpen(false);
    setMobileSiteActionsOpen(false);
    setMobileTagActionsOpen(false);
    setMobileSiteSortMode(false);
    setMobileTagSortMode(false);
    setSiteSortMode(false);
  }, [tab]);

  const selectedSiteSet = useMemo(() => new Set(selectedSiteIds), [selectedSiteIds]);
  const batchTagSet = useMemo(() => new Set(batchTagIds), [batchTagIds]);
  const exportSiteSet = useMemo(() => new Set(exportSiteIds), [exportSiteIds]);
  const exportTagSet = useMemo(() => new Set(exportTagIds), [exportTagIds]);
  const normalizedAdminSearch = adminSearch.trim().toLocaleLowerCase();
  const isSiteFiltered = Boolean(normalizedAdminSearch || siteTagFilterId !== 'all' || siteFavoriteFilter === 'favorites');
  const filteredSites = useMemo(() => {
    return sites.filter((site) => {
      if (siteTagFilterId !== 'all' && !site.tags.some((tag) => tag.id === siteTagFilterId)) {
        return false;
      }
      if (siteFavoriteFilter === 'favorites' && !site.is_favorite) {
        return false;
      }
      if (!normalizedAdminSearch) {
        return true;
      }
      return [
        site.title,
        site.description,
        site.default_url,
        site.lan_url,
        site.open_method,
        ...site.tags.map((tag) => tag.name)
      ].some((value) => value.toLocaleLowerCase().includes(normalizedAdminSearch));
    });
  }, [sites, siteTagFilterId, siteFavoriteFilter, normalizedAdminSearch]);
  const filteredTags = useMemo(() => {
    if (!normalizedAdminSearch) {
      return tags;
    }
    return tags.filter((tag) =>
      [tag.name, tag.icon, tag.is_default ? t('defaultStatus') : tag.is_enabled ? t('enabledStatus') : t('disabledStatus')]
        .some((value) => value.toLocaleLowerCase().includes(normalizedAdminSearch))
    );
  }, [tags, normalizedAdminSearch, t]);
  const currentAdminTitle = useMemo(() => {
    if (tab === 'tags') {
      return t('tagsTab');
    }
    if (tab === 'io') {
      return t('importExportTab');
    }
    if (tab === 'cron') {
      return t('cronTab');
    }
    if (tab === 'audit') {
      return t('auditTab');
    }
    if (tab === 'password') {
      return t('passwordTab');
    }
    return t('sitesTab');
  }, [t, tab]);

  function handleAdminError(error: unknown): boolean {
    if (!isUnauthorizedError(error)) {
      return false;
    }
    if (!reauthOpenRef.current) {
      reauthOpenRef.current = true;
      setReauthOpen(true);
      setReauthUsername(user?.username || username);
      setReauthPassword('');
      setReauthError('');
    }
    return true;
  }

  async function refreshData() {
    setLoading(true);
    try {
      const [siteList, tagList] = await Promise.all([listAdminSites(), listTags()]);
      setSites(siteList);
      setTags(tagList);
      setSiteOrder(Object.fromEntries(siteList.map((site) => [site.id, site.sort_order])));
      setTagOrder(Object.fromEntries(tagList.map((tag) => [tag.id, tag.sort_order])));
    } catch (error) {
      if (!handleAdminError(error)) {
        throw error;
      }
    } finally {
      setLoading(false);
    }
  }

  async function submitLogin(event: FormEvent) {
    event.preventDefault();
    if (loggingInRef.current) {
      return;
    }
    loggingInRef.current = true;
    setLoggingIn(true);
    setLoginError('');
    try {
      const session = await loginAdmin(password, username);
      setUser(session.user || null);
      setUsername(session.user?.username || username);
      reauthOpenRef.current = false;
      lastSessionCheckRef.current = Date.now();
      setReauthOpen(false);
      setAuthenticated(true);
      setPassword('');
    } catch {
      setLoginError(t('loginFailed'));
    } finally {
      loggingInRef.current = false;
      setLoggingIn(false);
    }
  }

  async function submitReauth(event: FormEvent) {
    event.preventDefault();
    if (reauthenticatingRef.current) {
      return;
    }
    reauthenticatingRef.current = true;
    setReauthenticating(true);
    setReauthError('');
    try {
      const session = await loginAdmin(reauthPassword, reauthUsername);
      const switchedAccount = Boolean(user && session.user && user.id !== session.user.id);
      if (switchedAccount) clearAdminSession();
      setUser(session.user || null);
      setUsername(session.user?.username || username);
      setAuthenticated(true);
      reauthOpenRef.current = false;
      lastSessionCheckRef.current = Date.now();
      setReauthOpen(false);
      setReauthPassword('');
      setReauthError('');
      setReauthVersion((version) => version + 1);
      setNotice(t('reloginSuccess'));
      if (switchedAccount || (sites.length === 0 && tags.length === 0)) {
        void refreshData();
      }
    } catch {
      setReauthError(t('loginFailed'));
    } finally {
      reauthenticatingRef.current = false;
      setReauthenticating(false);
    }
  }

  async function handleLogout() {
    try {
      await logoutAdmin();
    } catch (error) {
      if (!isUnauthorizedError(error)) {
        throw error;
      }
    }
    clearAdminSession();
  }

  function clearAdminSession() {
    reauthOpenRef.current = false;
    setReauthOpen(false);
    setReauthPassword('');
    setReauthError('');
    setLoginError('');
    setPassword('');
    setAuthenticated(false);
    setUser(null);
    setSites([]);
    setTags([]);
    setSelectedSiteIds([]);
    duplicatingSiteRef.current = false;
    setDuplicatingSiteId('');
    setSiteDraft(emptySiteForm);
    setTagDraft(emptyTagForm);
    setSitePanelOpen(false);
    setTagPanelOpen(false);
    setIconPickerOpen(false);
    setConfirmRequest(null);
    setImportReport(null);
    setNotice('');
    setTab('sites');
  }

  function openNewSite() {
    setEditingSiteId('');
    setSiteDraft(emptySiteForm);
    setIconPickerOpen(false);
    setSitePanelOpen(true);
  }

  function openEditSite(site: Site) {
    setEditingSiteId(site.id);
    setSiteDraft({
      title: site.title,
      description: site.description,
      default_url: site.default_url,
      lan_url: site.lan_url,
      open_method: site.open_method,
      icon_type: site.icon_type,
      icon_value: site.icon_value,
      background_color: site.background_color,
      only_name: site.only_name,
      is_enabled: site.is_enabled,
      is_favorite: site.is_favorite,
      sort_order: site.sort_order,
      tag_ids: site.tags.map((tag) => tag.id)
    });
    setIconPickerOpen(false);
    setSitePanelOpen(true);
  }

  async function submitSite(event: FormEvent) {
    event.preventDefault();
    if (savingSiteRef.current) {
      return;
    }
    savingSiteRef.current = true;
    setSavingSite(true);
    try {
      if (editingSiteId) {
        await updateSite(editingSiteId, siteDraft);
        setNotice(t('siteUpdated'));
      } else {
        await createSite(siteDraft);
        setNotice(t('siteCreated'));
      }
      setSitePanelOpen(false);
      await refreshData();
    } catch (error) {
      if (!handleAdminError(error)) {
        setNotice(error instanceof Error && error.message ? error.message : t('siteSaveFailed'));
      }
    } finally {
      savingSiteRef.current = false;
      setSavingSite(false);
    }
  }

  async function handleDuplicateSite(site: Site) {
    if (duplicatingSiteRef.current) {
      return;
    }
    duplicatingSiteRef.current = true;
    setDuplicatingSiteId(site.id);
    try {
      const created = await duplicateSite(site.id);
      await refreshData();
      openEditSite(created);
      setNotice(t('siteDuplicated'));
    } catch (error) {
      if (!handleAdminError(error)) {
        setNotice(error instanceof Error && error.message ? error.message : t('siteDuplicateFailed'));
      }
    } finally {
      duplicatingSiteRef.current = false;
      setDuplicatingSiteId('');
    }
  }

  function removeSite(site: Site) {
    setConfirmRequest({
      title: t('deleteSite'),
      message: t('confirmDeleteSiteNamed', { title: site.title }),
      confirmLabel: t('confirmDelete'),
      action: () => performRemoveSite(site.id)
    });
  }

  async function performRemoveSite(id: string) {
    try {
      await deleteSite(id);
      setSelectedSiteIds((current) => current.filter((item) => item !== id));
      setNotice(t('siteDeleted'));
      await refreshData();
    } catch (error) {
      if (!handleAdminError(error)) {
        throw error;
      }
    }
  }

  async function handleIconUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const icon = await uploadIcon(file);
      event.target.value = '';
      setSiteDraft((current) => ({
        ...current,
        icon_type: 'image',
        icon_value: icon.url
      }));
      setNotice(t('iconUploaded'));
    } catch (error) {
      if (!handleAdminError(error)) {
        throw error;
      }
    }
  }

  async function handleFetchIcon() {
    const targetURL = siteDraft.default_url.trim();
    if (!targetURL) {
      setNotice(t('fillDefaultURL'));
      return;
    }

    setIconFetching(true);
    try {
      let icon: IconResp;
      try {
        icon = await fetchWebsiteIcon(targetURL);
      } catch (error) {
        if (handleAdminError(error)) {
          return;
        }
        icon = await fetchAndUploadBrowserIcon(targetURL);
      }
      setSiteDraft((current) => ({
        ...current,
        icon_type: 'image',
        icon_value: icon.url
      }));
      setNotice(t('iconFetched'));
    } catch (error) {
      if (!handleAdminError(error)) {
        setNotice(t('iconFetchFailed'));
      }
    } finally {
      setIconFetching(false);
    }
  }

  function openNewTag() {
    setEditingTagId('');
    setTagDraft(emptyTagForm);
    setTagPanelOpen(true);
  }

  function openEditTag(tag: Tag) {
    setEditingTagId(tag.id);
    setTagDraft({
      name: tag.name,
      icon: tag.icon,
      color: tag.color || '#6366f1',
      sort_order: tag.sort_order,
      is_enabled: tag.is_enabled
    });
    setTagPanelOpen(true);
  }

  async function submitTag(event: FormEvent) {
    event.preventDefault();
    if (savingTagRef.current) {
      return;
    }
    savingTagRef.current = true;
    setSavingTag(true);
    try {
      if (editingTagId) {
        await updateTag(editingTagId, tagDraft);
        setNotice(t('tagUpdated'));
      } else {
        await createTag(tagDraft);
        setNotice(t('tagCreated'));
      }
      setTagPanelOpen(false);
      await refreshData();
    } catch (error) {
      if (!handleAdminError(error)) {
        setNotice(error instanceof Error && error.message ? error.message : t('tagSaveFailed'));
      }
    } finally {
      savingTagRef.current = false;
      setSavingTag(false);
    }
  }

  function removeTag(tag: Tag) {
    setConfirmRequest({
      title: t('deleteTag'),
      message: t('confirmDeleteTagNamed', { name: tag.name }),
      confirmLabel: t('confirmDelete'),
      action: () => performRemoveTag(tag.id)
    });
  }

  async function performRemoveTag(id: string) {
    try {
      await deleteTag(id);
      setNotice(t('tagDeleted'));
      await refreshData();
    } catch (error) {
      if (!handleAdminError(error)) {
        throw error;
      }
    }
  }

  async function makeDefaultTag(id: string) {
    try {
      await setDefaultTag(id);
      setNotice(t('defaultTagUpdated'));
      await refreshData();
    } catch (error) {
      if (!handleAdminError(error)) {
        throw error;
      }
    }
  }

  async function saveSiteOrder() {
    const previousSites = sites;
    const previousOrder = siteOrder;
    const nextSites = [...sites]
      .map((site) => ({ ...site, sort_order: Number(siteOrder[site.id] ?? site.sort_order) }))
      .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
    setSites(nextSites);
    try {
      await updateSiteOrder(toOrderItems(siteOrder));
      setNotice(t('siteOrderSaved'));
    } catch (error) {
      setSites(previousSites);
      setSiteOrder(previousOrder);
      if (!handleAdminError(error)) {
        setNotice(t('siteOrderUpdateFailed'));
      }
    }
  }

  async function saveSitesFromSortPanel(orderedFullSites: Site[]) {
    const previousSites = sites;
    const previousOrder = siteOrder;
    const nextOrder = buildSequentialOrder(orderedFullSites);
    const nextSites = orderedFullSites.map((site) => ({ ...site, sort_order: nextOrder[site.id] }));

    setSavingSiteOrder(true);
    setSites(nextSites);
    setSiteOrder(nextOrder);
    try {
      await updateSiteOrder(toOrderItems(nextOrder));
      setNotice(t('siteOrderSaved'));
    } catch (error) {
      setSites(previousSites);
      setSiteOrder(previousOrder);
      if (!handleAdminError(error)) {
        setNotice(t('siteOrderUpdateFailed'));
      }
    } finally {
      setSavingSiteOrder(false);
    }
  }

  async function saveTagOrder() {
    const previousTags = tags;
    const previousOrder = tagOrder;
    const nextTags = [...tags]
      .map((tag) => ({ ...tag, sort_order: Number(tagOrder[tag.id] ?? tag.sort_order) }))
      .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
    setTags(nextTags);
    try {
      await updateTagOrder(toOrderItems(tagOrder));
      setNotice(t('tagOrderSaved'));
    } catch (error) {
      setTags(previousTags);
      setTagOrder(previousOrder);
      if (!handleAdminError(error)) {
        setNotice(t('tagOrderUpdateFailed'));
      }
    }
  }

  function startSiteDrag(event: DragEvent<HTMLElement>, siteId: string) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', siteId);
    setDraggingSiteId(siteId);
    setSiteDropTarget(null);
  }

  function startTagDrag(event: DragEvent<HTMLElement>, tagId: string) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', tagId);
    setDraggingTagId(tagId);
    setTagDropTarget(null);
  }

  function handleSiteDragOver(event: DragEvent<HTMLTableRowElement>, targetId: string) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (!draggingSiteId || draggingSiteId === targetId) {
      setSiteDropTarget(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' = event.clientY - rect.top > rect.height / 2 ? 'after' : 'before';
    setSiteDropTarget((current) =>
      current?.id === targetId && current.position === position ? current : { id: targetId, position }
    );
  }

  function handleTagDragOver(event: DragEvent<HTMLTableRowElement>, targetId: string) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (!draggingTagId || draggingTagId === targetId) {
      setTagDropTarget(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' = event.clientY - rect.top > rect.height / 2 ? 'after' : 'before';
    setTagDropTarget((current) =>
      current?.id === targetId && current.position === position ? current : { id: targetId, position }
    );
  }

  async function dropSite(event: DragEvent<HTMLTableRowElement>, targetId: string) {
    event.preventDefault();
    const sourceId = draggingSiteId || event.dataTransfer.getData('text/plain');
    const rect = event.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      siteDropTarget?.id === targetId
        ? siteDropTarget.position
        : event.clientY - rect.top > rect.height / 2
          ? 'after'
          : 'before';
    setDraggingSiteId('');
    setSiteDropTarget(null);
    if (!sourceId || sourceId === targetId) {
      return;
    }

    const previousSites = sites;
    const previousOrder = siteOrder;
    const nextSitesRaw = moveItemRelative(sites, sourceId, targetId, position);
    const nextOrder = buildSequentialOrder(nextSitesRaw);
    const nextSites = nextSitesRaw.map((site) => ({ ...site, sort_order: nextOrder[site.id] }));
    setSites(nextSites);
    setSiteOrder(nextOrder);
    try {
      await updateSiteOrder(toOrderItems(nextOrder));
      setNotice(t('siteOrderUpdated'));
    } catch (error) {
      setSites(previousSites);
      setSiteOrder(previousOrder);
      if (!handleAdminError(error)) {
        setNotice(t('siteOrderUpdateFailed'));
      }
    }
  }

  async function dropTag(event: DragEvent<HTMLTableRowElement>, targetId: string) {
    event.preventDefault();
    const sourceId = draggingTagId || event.dataTransfer.getData('text/plain');
    const rect = event.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      tagDropTarget?.id === targetId
        ? tagDropTarget.position
        : event.clientY - rect.top > rect.height / 2
          ? 'after'
          : 'before';
    setDraggingTagId('');
    setTagDropTarget(null);
    if (!sourceId || sourceId === targetId) {
      return;
    }

    const previousTags = tags;
    const previousOrder = tagOrder;
    const nextTagsRaw = moveItemRelative(tags, sourceId, targetId, position);
    const nextOrder = buildSequentialOrder(nextTagsRaw);
    const nextTags = nextTagsRaw.map((tag) => ({ ...tag, sort_order: nextOrder[tag.id] }));
    setTags(nextTags);
    setTagOrder(nextOrder);
    try {
      await updateTagOrder(toOrderItems(nextOrder));
      setNotice(t('tagOrderUpdated'));
    } catch (error) {
      setTags(previousTags);
      setTagOrder(previousOrder);
      if (!handleAdminError(error)) {
        setNotice(t('tagOrderUpdateFailed'));
      }
    }
  }

  function handleBatchDelete() {
    if (selectedSiteIds.length === 0) {
      return;
    }
    setConfirmRequest({
      title: t('batchDelete'),
      message: t('confirmBatchDelete', { count: selectedSiteIds.length }),
      confirmLabel: t('confirmDelete'),
      action: performBatchDelete
    });
  }

  async function performBatchDelete() {
    try {
      await batchDeleteSites(selectedSiteIds);
      setSelectedSiteIds([]);
      setBatchTagIds([]);
      setSiteSelectionMode(false);
      setMobileBatchTagsOpen(false);
      setNotice(t('batchDeleteDone'));
      await refreshData();
    } catch (error) {
      if (!handleAdminError(error)) {
        throw error;
      }
    }
  }

  async function handleBatchTags(action: 'add' | 'remove') {
    if (selectedSiteIds.length === 0 || batchTagIds.length === 0) {
      setNotice(t('chooseSitesAndTags'));
      return;
    }
    try {
      await batchUpdateSiteTags(selectedSiteIds, batchTagIds, action);
      setNotice(action === 'add' ? t('batchAddTagDone') : t('batchRemoveTagDone'));
      setMobileBatchTagsOpen(false);
      await refreshData();
    } catch (error) {
      if (!handleAdminError(error)) {
        throw error;
      }
    }
  }

  function selectExportMode(mode: ExportMode) {
    setExportMode(mode);
    setExportIncludeSafeKeep(mode === 'all');
  }

  async function downloadExport(mode: ExportMode) {
    const req =
      mode === 'sites'
        ? { site_ids: exportSiteIds, include_safekeep: exportIncludeSafeKeep }
        : mode === 'tags'
          ? { tag_ids: exportTagIds, include_safekeep: exportIncludeSafeKeep }
          : { include_safekeep: exportIncludeSafeKeep };
    if (mode === 'sites' && exportSiteIds.length === 0) {
      setNotice(t('chooseSites'));
      return;
    }
    if (mode === 'tags' && exportTagIds.length === 0) {
      setNotice(t('chooseTags'));
      return;
    }

    try {
      const file = await exportConfig(req);
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.fileName;
      link.click();
      URL.revokeObjectURL(url);
      setNotice(t('exportStarted'));
    } catch (error) {
      if (!handleAdminError(error)) {
        throw error;
      }
    }
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const report = await importConfig(file);
      setImportReport(report);
      setNotice(t('importDone'));
      await refreshData();
    } catch (error) {
      if (!handleAdminError(error)) {
        setNotice(t('importFailed'));
      }
    } finally {
      event.target.value = '';
    }
  }

  async function submitRestorePassword(event: FormEvent) {
    event.preventDefault();
    if (restoringPasswordRef.current) {
      return;
    }
    setLoginError('');
    setRestoreNotice('');
    if (restoreForm.next.length < 8) {
      setLoginError(t('passwordMin'));
      return;
    }
    if (restoreForm.next !== restoreForm.confirm) {
      setLoginError(t('passwordMismatch'));
      return;
    }

    restoringPasswordRef.current = true;
    setRestoringPassword(true);
    try {
      await restoreAdminPassword(restoreForm.token, restoreForm.next);
      setRestoreForm({ token: '', next: '', confirm: '' });
      setRestoreNotice(t('restoreSuccess'));
    } catch {
      setLoginError(t('restoreTokenInvalid'));
    } finally {
      restoringPasswordRef.current = false;
      setRestoringPassword(false);
    }
  }

  function toggleSiteSelection(id: string) {
    setSelectedSiteIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function toggleString(current: string[], id: string, setter: (value: string[]) => void) {
    setter(current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function clearSiteSelection() {
    setSelectedSiteIds([]);
    setBatchTagIds([]);
    setSiteSelectionMode(false);
    setMobileBatchTagsOpen(false);
  }

  async function moveSiteByStep(siteId: string, direction: -1 | 1) {
    const currentIndex = filteredSites.findIndex((site) => site.id === siteId);
    const target = filteredSites[currentIndex + direction];
    if (currentIndex < 0 || !target) {
      return;
    }

    const previousSites = sites;
    const previousOrder = siteOrder;
    const nextSitesRaw = swapItemsById(sites, siteId, target.id);
    const nextOrder = buildSequentialOrder(nextSitesRaw);
    const nextSites = nextSitesRaw.map((site) => ({ ...site, sort_order: nextOrder[site.id] }));
    setSites(nextSites);
    setSiteOrder(nextOrder);
    try {
      await updateSiteOrder(toOrderItems(nextOrder));
      setNotice(t('siteOrderUpdated'));
    } catch (error) {
      setSites(previousSites);
      setSiteOrder(previousOrder);
      if (!handleAdminError(error)) {
        setNotice(t('siteOrderUpdateFailed'));
      }
    }
  }

  async function moveTagByStep(tagId: string, direction: -1 | 1) {
    const currentIndex = filteredTags.findIndex((tag) => tag.id === tagId);
    const target = filteredTags[currentIndex + direction];
    if (currentIndex < 0 || !target) {
      return;
    }

    const previousTags = tags;
    const previousOrder = tagOrder;
    const nextTagsRaw = swapItemsById(tags, tagId, target.id);
    const nextOrder = buildSequentialOrder(nextTagsRaw);
    const nextTags = nextTagsRaw.map((tag) => ({ ...tag, sort_order: nextOrder[tag.id] }));
    setTags(nextTags);
    setTagOrder(nextOrder);
    try {
      await updateTagOrder(toOrderItems(nextOrder));
      setNotice(t('tagOrderUpdated'));
    } catch (error) {
      setTags(previousTags);
      setTagOrder(previousOrder);
      if (!handleAdminError(error)) {
        setNotice(t('tagOrderUpdateFailed'));
      }
    }
  }

  if (checking) {
    return <AdminState text={t('checkingSession')} />;
  }

  if (sessionCheckError) {
    return (
      <main className="admin-login">
        <div className="login-panel">
          <div className="auth-preferences">
            <PreferenceControls iconOnly />
          </div>
          <div className="login-mark">
            <Shield size={26} aria-hidden="true" />
          </div>
          <h1>{t('adminLogin')}</h1>
          <p className="form-error">{t('sessionCheckFailed')}</p>
          <button
            className="primary-button"
            type="button"
            onClick={() => setSessionCheckAttempt((count) => count + 1)}
          >
            <RefreshCw size={17} aria-hidden="true" />
            {t('retry')}
          </button>
          <button
            className="secondary-btn"
            type="button"
            onClick={() => (onNavigate ? onNavigate('/') : (window.location.href = '/'))}
          >
            {t('visitorHome')}
          </button>
        </div>
        <VersionBadge />
      </main>
    );
  }

  if (restoreMode) {
    return (
      <main className="admin-login">
        <form className="login-panel restore-panel" onSubmit={submitRestorePassword}>
          <div className="auth-preferences">
            <PreferenceControls iconOnly />
          </div>
          <div className="login-mark">
            <KeyRound size={26} aria-hidden="true" />
          </div>
          <h1>{t('restorePasswordTitle')}</h1>
          <p className="form-note">{t('restoreModeNote')}</p>
          <label>
            <span>{t('restoreToken')}</span>
            <input
              type="password"
              value={restoreForm.token}
              onChange={(event) => setRestoreForm({ ...restoreForm, token: event.target.value })}
              autoFocus
              required
            />
          </label>
          <label>
            <span>{t('newPassword')}</span>
            <input
              type="password"
              value={restoreForm.next}
              onChange={(event) => setRestoreForm({ ...restoreForm, next: event.target.value })}
              required
            />
          </label>
          <label>
            <span>{t('confirmNewPassword')}</span>
            <input
              type="password"
              value={restoreForm.confirm}
              onChange={(event) => setRestoreForm({ ...restoreForm, confirm: event.target.value })}
              required
            />
          </label>
          {loginError && <p className="form-error">{loginError}</p>}
          {restoreNotice && <p className="form-success">{restoreNotice}</p>}
          <button className="primary-button" type="submit" disabled={restoringPassword}>
            {restoringPassword ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
            {restoringPassword ? t('saving') : t('resetPassword')}
          </button>
          <p className="form-note">{t('restoreDoneNote')}</p>
        </form>
        <VersionBadge />
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className="admin-login">
        <form className="login-panel" onSubmit={submitLogin}>
          <div className="auth-preferences">
            <PreferenceControls iconOnly />
          </div>
          <div className="login-mark">
            <Shield size={26} aria-hidden="true" />
          </div>
          <h1>{t('adminLogin')}</h1>
          <label>
            <span>{t('username')}</span>
            <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required maxLength={64} />
            <small className="field-hint">{t('defaultUsernameHint')}</small>
          </label>
          <label>
            <span>{t('password')}</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              autoFocus
              required
            />
          </label>
          {loginError && <p className="form-error">{loginError}</p>}
          <button className="primary-button" type="submit" disabled={loggingIn}>
            {loggingIn ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <LogIn size={17} aria-hidden="true" />}
            {loggingIn ? t('checkingSession') : t('login')}
          </button>
        </form>
        <VersionBadge />
      </main>
    );
  }

  return (
    <main className={tab === 'sites' && selectedSiteIds.length > 0 ? 'admin-shell mobile-dock-active' : 'admin-shell'}>
      <aside className="admin-sidebar" aria-label={t('adminModules')}>
        <div className="admin-sidebar-brand">
          <strong>NAVBOX</strong>
          <span>{t('adminLogin').replace('Navbox ', '')}</span>
        </div>
        <nav className="admin-tabs" aria-label={t('adminModules')}>
          <AdminTabButton active={tab === 'sites'} onClick={() => setTab('sites')} icon={Settings} label={t('sitesTab')} mobileLabel={t('sitesTab')} />
          <AdminTabButton active={tab === 'tags'} onClick={() => setTab('tags')} icon={Tags} label={t('tagsTab')} mobileLabel={t('tagsTab')} />
          {isAdmin && <AdminTabButton active={tab === 'io'} onClick={() => setTab('io')} icon={FileUp} label={t('importExportTab')} mobileLabel={t('importShortTab')} />}
          <AdminTabButton active={tab === 'cron'} onClick={() => setTab('cron')} icon={Clock} label={t('cronTab')} mobileLabel={t('cronShortTab')} />
          <AdminTabButton active={tab === 'audit'} onClick={() => setTab('audit')} icon={ScrollText} label={t('auditTab')} mobileLabel={t('auditShortTab')} />
          <AdminTabButton active={tab === 'password'} onClick={() => setTab('password')} icon={KeyRound} label={t('passwordTab')} mobileLabel={t('accountsShortTab')} />
        </nav>
        <div className="admin-sidebar-status">
          <span>{t('currentStatus')}</span>
          <strong>{t('savedStatus')}</strong>
          <VersionBadge />
        </div>
      </aside>
      <header className="admin-header">
        <div className="admin-title-block">
          <span className="admin-eyebrow">{t('adminEyebrow')}</span>
          <h1>{currentAdminTitle}</h1>
          <p>{tab === 'password' ? t('accountsSubtitle') : t('adminSubtitle')}</p>
        </div>
        <button
          className="mobile-admin-menu-trigger toolbar-icon-button"
          type="button"
          onClick={() => setMobileAdminMenuOpen(true)}
          title={t('adminQuickMenu')}
          aria-label={t('adminQuickMenu')}
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </button>
        <div className="admin-header-actions desktop-admin-actions">
          <PreferenceControls iconOnly />
          <button
            className="toolbar-icon-button"
            type="button"
            onClick={() => (onNavigate ? onNavigate('/') : (window.location.href = '/'))}
            title={t('visitorHome')}
            aria-label={t('visitorHome')}
          >
            <Home size={15} aria-hidden="true" />
          </button>
          <button
            className="toolbar-icon-button"
            type="button"
            onClick={handleLogout}
            title={t('logout')}
            aria-label={t('logout')}
          >
            <LogOut size={15} aria-hidden="true" />
          </button>
        </div>
      </header>

      <MobileAdminMenu
        open={mobileAdminMenuOpen}
        onClose={() => setMobileAdminMenuOpen(false)}
        onHome={() => (onNavigate ? onNavigate('/') : (window.location.href = '/'))}
        onLogout={handleLogout}
      />

      {(tab === 'sites' || tab === 'tags') && (
        <section className="admin-stat-grid" aria-label={t('adminStats', { sites: sites.length, tags: tags.length })}>
          <div className="admin-stat-card">
            <span className="stat-icon"><Globe size={18} aria-hidden="true" /></span>
            <div className="stat-copy">
              <strong>{sites.length}</strong>
              <span>{t('totalSites')}</span>
            </div>
          </div>
          <div className="admin-stat-card">
            <span className="stat-icon stat-icon-tags"><Tags size={18} aria-hidden="true" /></span>
            <div className="stat-copy">
              <strong>{tags.length}</strong>
              <span>{t('totalTags')}</span>
            </div>
          </div>
          <div className="admin-stat-card">
            <span className="stat-icon stat-icon-favorite"><Heart size={18} aria-hidden="true" /></span>
            <div className="stat-copy">
              <strong>{sites.filter((site) => site.is_favorite).length}</strong>
              <span>{t('favoriteSites')}</span>
            </div>
          </div>
          <div className="admin-stat-card">
            <span className="stat-icon stat-icon-untagged"><CircleDashed size={18} aria-hidden="true" /></span>
            <div className="stat-copy">
              <strong>{sites.filter((site) => site.tags.length === 0).length}</strong>
              <span>{t('uncategorizedSites')}</span>
            </div>
          </div>
        </section>
      )}

      {notice && <div className="toast">{notice}</div>}
      {loading && <AdminState text={t('refreshing')} />}

      {!loading && !isAdmin && (tab === 'sites' || tab === 'tags') && (
        <section className="admin-section">
          <p className="field-hint">{t('accountReadOnlyHint')}</p>
          <div className="account-records">
            {(tab === 'sites' ? sites.length : tags.length) === 0 && <p>{t(tab === 'sites' ? 'noSites' : 'noTags')}</p>}
            {tab === 'sites' ? sites.map((site) => (
              <article className="account-record" key={site.id}>
                <div className="account-record-info">
                  <div className="account-record-title"><strong>{site.title}</strong><span className={site.is_enabled ? 'status-pill active' : 'status-pill'}>{site.is_enabled ? t('enabledStatus') : t('disabledStatus')}</span></div>
                  <p>{site.description}</p>
                  <p>{site.default_url}</p>
                  <p>{site.tags.map((tag) => tag.name).join(' · ')}</p>
                </div>
              </article>
            )) : tags.map((tag) => (
              <article className="account-record" key={tag.id}>
                <div className="account-record-info">
                  <div className="account-record-title"><strong>{tag.name}</strong><span className={tag.is_enabled ? 'status-pill active' : 'status-pill'}>{tag.is_enabled ? t('enabledStatus') : t('disabledStatus')}</span></div>
                  <p>{t('siteCount')}: {tag.site_count}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {!loading && tab === 'sites' && isAdmin && (
        <section className="admin-section">
          {!siteSortMode && (
            <div className="admin-actions">
              <button className="primary-button" type="button" onClick={openNewSite}>
                <Plus size={17} aria-hidden="true" />
                {t('newSite')}
              </button>
              <button className="desktop-only" type="button" onClick={() => setSiteSortMode(true)} disabled={sites.length < 2}>
                <ArrowUpDown size={17} aria-hidden="true" />
                {t('sortSitesBtn')}
              </button>
              <button className="mobile-only mobile-more-action" type="button" onClick={() => setMobileSiteActionsOpen(true)}>
                <MoreHorizontal size={17} aria-hidden="true" />
                {t('more')}
              </button>
              {selectedSiteIds.length > 0 && <button className="desktop-only" type="button" onClick={handleBatchDelete}>
                <Trash2 size={17} aria-hidden="true" />
                {t('batchDelete')}
              </button>}
            </div>
          )}

          <MobileActionMenu open={mobileSiteActionsOpen} title={t('siteActions')} onClose={() => setMobileSiteActionsOpen(false)}>
            <button type="button" onClick={() => {
              setMobileSiteActionsOpen(false);
              setSiteSortMode(true);
            }} disabled={sites.length < 2}>
              <ArrowUpDown size={17} aria-hidden="true" />
              {t('sortSitesBtn')}
            </button>
            <button type="button" onClick={() => {
              setMobileSiteActionsOpen(false);
              saveSiteOrder();
            }}>
              <Save size={17} aria-hidden="true" />
              {t('saveOrder')}
            </button>
            <button type="button" onClick={() => {
              setSiteSelectionMode((current) => !current);
              setMobileSiteActionsOpen(false);
            }}>
              <Check size={17} aria-hidden="true" />
              {siteSelectionMode ? t('done') : t('batchMode')}
            </button>
            <button type="button" onClick={() => {
              setMobileSiteSortMode((current) => !current);
              setMobileSiteActionsOpen(false);
            }}>
              <GripVertical size={17} aria-hidden="true" />
              {mobileSiteSortMode ? t('done') : t('sortMode')}
            </button>
          </MobileActionMenu>

          <AdminListControls
            search={adminSearch}
            onSearchChange={setAdminSearch}
            tags={tags}
            tagFilterId={siteTagFilterId}
            onTagFilterChange={setSiteTagFilterId}
            favoriteFilter={siteFavoriteFilter}
            onFavoriteFilterChange={setSiteFavoriteFilter}
            mode="sites"
          />

          {siteSortMode ? (
            <SiteSortPanel
              sites={sites}
              filteredSites={filteredSites}
              isFiltered={isSiteFiltered}
              saving={savingSiteOrder}
              onSave={saveSitesFromSortPanel}
              onClose={() => setSiteSortMode(false)}
            />
          ) : (
            <>
              <BatchTagBar
                tags={tags}
                selected={batchTagSet}
                selectedSiteCount={selectedSiteIds.length}
                onToggle={(id) => toggleString(batchTagIds, id, setBatchTagIds)}
                onAdd={() => handleBatchTags('add')}
                onRemove={() => handleBatchTags('remove')}
              />

              {filteredSites.length === 0 ? (
                <AdminState text={t('noSites')} />
              ) : (
                <>
                  <div className="admin-table-wrap">
                    <table className="admin-table site-management-table">
                      <thead>
                        <tr>
                          <th className="drag-cell">{t('drag')}</th>
                          <th>{t('select')}</th>
                          <th>{t('site')}</th>
                          <th>Tag</th>
                          <th>{t('openMethod')}</th>
                          <th>{t('favoriteColumn')}</th>
                          <th className="sort-cell">{t('sort')}</th>
                          <th>{t('actions')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSites.map((site) => (
                          <tr
                            className={[
                              draggingSiteId === site.id ? 'dragging-row' : '',
                              selectedSiteSet.has(site.id) ? 'selected-row' : '',
                              siteDropTarget?.id === site.id
                                ? siteDropTarget.position === 'before'
                                  ? 'drop-before'
                                  : 'drop-after'
                                : ''
                            ].filter(Boolean).join(' ') || undefined}
                            key={site.id}
                            onDragOver={(event) => handleSiteDragOver(event, site.id)}
                            onDrop={(event) => dropSite(event, site.id)}
                          >
                            <td className="drag-cell" data-label={t('drag')}>
                              <span
                                className="drag-handle"
                                draggable
                                onDragStart={(event) => startSiteDrag(event, site.id)}
                                onDragEnd={() => {
                                  setDraggingSiteId('');
                                  setSiteDropTarget(null);
                                }}
                                role="button"
                                tabIndex={0}
                                title={t('dragSort')}
                                aria-label={`${t('dragSort')} ${site.title}`}
                              >
                                <GripVertical size={16} aria-hidden="true" />
                              </span>
                            </td>
                            <td className="select-cell" data-label={t('select')}>
                              <input
                                type="checkbox"
                                checked={selectedSiteSet.has(site.id)}
                                onChange={() => toggleSiteSelection(site.id)}
                                aria-label={t('selectSite', { title: site.title })}
                              />
                            </td>
                            <td className="site-cell" data-label={t('site')}>
                              <strong className="site-title-with-status">
                                {site.title}
                                <small className={site.is_enabled ? 'status-pill active' : 'status-pill'}>
                                  {site.is_enabled ? t('enabledStatus') : t('siteDisabled')}
                                </small>
                              </strong>
                              <span>{site.default_url}</span>
                            </td>
                            <td className="tag-cell" data-label="Tag">
                              <div className="table-tags">
                                {site.tags.length > 0 ? (
                                  site.tags.map((tag) => (
                                    <span className="table-tag" key={tag.id}>{tag.name}</span>
                                  ))
                                ) : (
                                  <span className="table-tag muted">{t('uncategorized')}</span>
                                )}
                              </div>
                            </td>
                            <td className="open-cell" data-label={t('openMethod')}>
                              <span className="status-pill">{site.open_method === 'current_window' ? t('currentTab') : t('newTab')}</span>
                            </td>
                            <td className="favorite-cell" data-label={t('favoriteColumn')}>
                              <span className={site.is_favorite ? 'status-pill favorite-pill active' : 'status-pill favorite-pill'}>
                                {site.is_favorite ? t('yes') : t('no')}
                              </span>
                            </td>
                            <td className="sort-cell" data-label={t('sort')}>
                              <input
                                className="order-input"
                                type="number"
                                value={siteOrder[site.id] ?? site.sort_order}
                                onChange={(event) => setSiteOrder({ ...siteOrder, [site.id]: Number(event.target.value) })}
                              />
                            </td>
                            <td className="actions-cell" data-label={t('actions')}>
                              <div className="row-actions">
                                <button
                                  type="button"
                                  onClick={() => void handleDuplicateSite(site)}
                                  disabled={duplicatingSiteId !== ''}
                                  title={t('copySite')}
                                  aria-label={`${t('copySite')} ${site.title}`}
                                >
                                  {duplicatingSiteId === site.id ? (
                                    <Loader2 className="spin" size={16} aria-hidden="true" />
                                  ) : (
                                    <Copy size={16} aria-hidden="true" />
                                  )}
                                </button>
                                <button type="button" onClick={() => openEditSite(site)} title={t('editSite')}>
                                  <Pencil size={16} aria-hidden="true" />
                                </button>
                                <button className="row-danger" type="button" onClick={() => removeSite(site)} title={t('deleteSite')}>
                                  <Trash2 size={16} aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="admin-mobile-list">
                    {filteredSites.map((site, index) => (
                      <MobileSiteCard
                        key={site.id}
                        site={site}
                        selected={selectedSiteSet.has(site.id)}
                        selectionMode={siteSelectionMode}
                        sortMode={mobileSiteSortMode}
                        duplicating={duplicatingSiteId === site.id}
                        duplicateDisabled={duplicatingSiteId !== ''}
                        canMoveUp={index > 0}
                        canMoveDown={index < filteredSites.length - 1}
                        onToggleSelection={() => toggleSiteSelection(site.id)}
                        onDuplicate={() => void handleDuplicateSite(site)}
                        onEdit={() => openEditSite(site)}
                        onDelete={() => removeSite(site)}
                        onMoveUp={() => moveSiteByStep(site.id, -1)}
                        onMoveDown={() => moveSiteByStep(site.id, 1)}
                      />
                    ))}
                  </div>
                </>
              )}
              <MobileBatchDock
                tags={tags}
                selectedTagCount={batchTagIds.length}
                selectedSiteCount={selectedSiteIds.length}
                onOpenTags={() => setMobileBatchTagsOpen(true)}
                onAdd={() => handleBatchTags('add')}
                onRemove={() => handleBatchTags('remove')}
                onDelete={handleBatchDelete}
                onClear={clearSiteSelection}
              />
              <MobileTagSheet
                open={mobileBatchTagsOpen}
                tags={tags}
                selected={batchTagSet}
                onToggle={(id) => toggleString(batchTagIds, id, setBatchTagIds)}
                onClose={() => setMobileBatchTagsOpen(false)}
              />
            </>
          )}
        </section>
      )}

      {!loading && tab === 'tags' && isAdmin && (
        <section className="admin-section">
          <div className="admin-actions">
            <button className="primary-button" type="button" onClick={openNewTag}>
              <Plus size={17} aria-hidden="true" />
              {t('newTag')}
            </button>
            <button className="desktop-only" type="button" onClick={saveTagOrder}>
              <Save size={17} aria-hidden="true" />
              {t('saveOrder')}
            </button>
            <button className="mobile-only mobile-more-action" type="button" onClick={() => setMobileTagActionsOpen(true)}>
              <MoreHorizontal size={17} aria-hidden="true" />
              {t('more')}
            </button>
          </div>
          <MobileActionMenu open={mobileTagActionsOpen} title={t('tagActions')} onClose={() => setMobileTagActionsOpen(false)}>
            <button type="button" onClick={() => {
              setMobileTagActionsOpen(false);
              saveTagOrder();
            }}>
              <Save size={17} aria-hidden="true" />
              {t('saveOrder')}
            </button>
            <button type="button" onClick={() => {
              setMobileTagSortMode((current) => !current);
              setMobileTagActionsOpen(false);
            }}>
              <GripVertical size={17} aria-hidden="true" />
              {mobileTagSortMode ? t('done') : t('sortMode')}
            </button>
          </MobileActionMenu>
          <AdminListControls
            search={adminSearch}
            onSearchChange={setAdminSearch}
            tags={tags}
            tagFilterId={siteTagFilterId}
            onTagFilterChange={setSiteTagFilterId}
            favoriteFilter={siteFavoriteFilter}
            onFavoriteFilterChange={setSiteFavoriteFilter}
            mode="tags"
          />
          {filteredTags.length === 0 ? (
            <AdminState text={t('noTags')} />
          ) : (
            <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('drag')}</th>
                  <th>Tag</th>
                  <th>{t('status')}</th>
                  <th>{t('siteCount')}</th>
                  <th>{t('sort')}</th>
                  <th>{t('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredTags.map((tag) => (
                  <tr
                    className={[
                      draggingTagId === tag.id ? 'dragging-row' : '',
                      tagDropTarget?.id === tag.id
                        ? tagDropTarget.position === 'before'
                          ? 'drop-before'
                          : 'drop-after'
                        : ''
                    ].filter(Boolean).join(' ') || undefined}
                    key={tag.id}
                    onDragOver={(event) => handleTagDragOver(event, tag.id)}
                    onDrop={(event) => dropTag(event, tag.id)}
                  >
                    <td className="drag-cell" data-label={t('drag')}>
                      <span
                        className="drag-handle"
                        draggable
                        onDragStart={(event) => startTagDrag(event, tag.id)}
                        onDragEnd={() => {
                          setDraggingTagId('');
                          setTagDropTarget(null);
                        }}
                        role="button"
                        tabIndex={0}
                        title={t('dragSort')}
                        aria-label={`${t('dragSort')} ${tag.name}`}
                      >
                        <GripVertical size={16} aria-hidden="true" />
                      </span>
                    </td>
                    <td className="site-cell" data-label="Tag">
                      <strong>
                        <span className="color-swatch" style={{ background: tag.color || '#6366f1' }} />
                        {tag.name}
                      </strong>
                      <span>{tag.icon || t('noIcon')}</span>
                    </td>
                    <td className="status-cell" data-label={t('status')}>
                      <span className={tag.is_enabled ? 'status-pill active' : 'status-pill'}>
                        {tag.is_default ? t('defaultStatus') : tag.is_enabled ? t('enabledStatus') : t('disabledStatus')}
                      </span>
                    </td>
                    <td className="count-cell" data-label={t('siteCount')}>{tag.site_count}</td>
                    <td className="sort-cell" data-label={t('sort')}>
                      <input
                        className="order-input"
                        type="number"
                        value={tagOrder[tag.id] ?? tag.sort_order}
                        onChange={(event) => setTagOrder({ ...tagOrder, [tag.id]: Number(event.target.value) })}
                      />
                    </td>
                    <td className="actions-cell" data-label={t('actions')}>
                      <div className="row-actions">
                        {!tag.is_default && (
                          <button type="button" onClick={() => makeDefaultTag(tag.id)} title={t('setDefault')}>
                            <Check size={16} aria-hidden="true" />
                          </button>
                        )}
                        <button type="button" onClick={() => openEditTag(tag)} title={t('editTag')}>
                          <Pencil size={16} aria-hidden="true" />
                        </button>
                        <button className="row-danger" type="button" onClick={() => removeTag(tag)} title={t('deleteTag')}>
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-mobile-list">
            {filteredTags.map((tag, index) => (
              <MobileTagCard
                key={tag.id}
                tag={tag}
                sortMode={mobileTagSortMode}
                canMoveUp={index > 0}
                canMoveDown={index < filteredTags.length - 1}
                onSetDefault={() => makeDefaultTag(tag.id)}
                onEdit={() => openEditTag(tag)}
                onDelete={() => removeTag(tag)}
                onMoveUp={() => moveTagByStep(tag.id, -1)}
                onMoveDown={() => moveTagByStep(tag.id, 1)}
              />
            ))}
          </div>
            </>
          )}
        </section>
      )}

      {!loading && tab === 'io' && isAdmin && (
        <section className="admin-section admin-grid-two">
          <div className="admin-tool-panel">
            <h2>{t('export')}</h2>
            <div className="stack">
              <div className="export-scope" role="group" aria-label={t('exportScope')}>
                <button
                  className={exportMode === 'all' ? 'active' : undefined}
                  type="button"
                  onClick={() => selectExportMode('all')}
                >
                  {t('exportScopeAll')}
                </button>
                <button
                  className={exportMode === 'sites' ? 'active' : undefined}
                  type="button"
                  onClick={() => selectExportMode('sites')}
                >
                  {t('exportScopeSites')}
                </button>
                <button
                  className={exportMode === 'tags' ? 'active' : undefined}
                  type="button"
                  onClick={() => selectExportMode('tags')}
                >
                  {t('exportScopeTags')}
                </button>
              </div>

              {exportMode === 'sites' && (
                <div className="export-picker">
                  <div className="export-picker-header">
                    <strong>{t('siteSelection')}</strong>
                    <span>{t('selectedCount', { count: exportSiteIds.length })}</span>
                    <div className="export-picker-actions">
                      <button type="button" onClick={() => setExportSiteIds(sites.map((site) => site.id))}>
                        {t('selectAll')}
                      </button>
                      <button type="button" onClick={() => setExportSiteIds([])}>
                        {t('clearSelection')}
                      </button>
                    </div>
                  </div>
                  <div className="export-list">
                    {sites.map((site) => (
                      <label className="export-option" key={site.id}>
                        <input
                          type="checkbox"
                          checked={exportSiteSet.has(site.id)}
                          onChange={() => toggleString(exportSiteIds, site.id, setExportSiteIds)}
                        />
                        <span className="export-option-main">
                          <strong>{site.title}</strong>
                          <span>{site.default_url}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {exportMode === 'tags' && (
                <div className="export-picker">
                  <div className="export-picker-header">
                    <strong>{t('tagSelection')}</strong>
                    <span>{t('selectedCount', { count: exportTagIds.length })}</span>
                    <div className="export-picker-actions">
                      <button type="button" onClick={() => setExportTagIds(tags.map((tag) => tag.id))}>
                        {t('selectAll')}
                      </button>
                      <button type="button" onClick={() => setExportTagIds([])}>
                        {t('clearSelection')}
                      </button>
                    </div>
                  </div>
                  <div className="checkbox-list">
                    {tags.map((tag) => (
                      <label key={tag.id}>
                        <input
                          type="checkbox"
                          checked={exportTagSet.has(tag.id)}
                          onChange={() => toggleString(exportTagIds, tag.id, setExportTagIds)}
                        />
                        <span>{tag.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <label className="export-option export-option-wrap">
                <input
                  type="checkbox"
                  checked={exportIncludeSafeKeep}
                  onChange={(event) => setExportIncludeSafeKeep(event.target.checked)}
                />
                <span className="export-option-main">
                  <strong>{t('exportIncludeSafeKeep')}</strong>
                  <span>{t('exportIncludeSafeKeepHint')}</span>
                </span>
              </label>

              <button className="primary-button" type="button" onClick={() => downloadExport(exportMode)}>
                <Download size={17} aria-hidden="true" />
                {t('exportNow')}
              </button>
            </div>
          </div>

          <div className="admin-tool-panel">
            <h2>{t('import')}</h2>
            <label className="file-button">
              <Upload size={17} aria-hidden="true" />
              {t('chooseZipImport')}
              <input type="file" accept=".zip,application/zip" onChange={handleImport} />
            </label>
            {importReport && (
              <div className="report-box">
                <strong>{t('importResult')}</strong>
                <span>{t('importedSummary', {
                  sites: importReport.imported.sites,
                  tags: importReport.imported.tags,
                  icons: importReport.imported.icons
                })}</span>
                <span>{t('skippedSummary', {
                  sites: importReport.skipped.sites,
                  tags: importReport.skipped.tags,
                  icons: importReport.skipped.icons
                })}</span>
                {(importReport.imported.safekeep ?? 0) > 0 && (
                  <span>{t('importSafeKeepImported')}</span>
                )}
                {(importReport.skipped.safekeep ?? 0) > 0 && (
                  <span>{t('importSafeKeepSkipped')}</span>
                )}
                {importReport.conflicts.slice(0, 5).map((conflict, index) => (
                  <span key={`${conflict.type}-${conflict.id}-${index}`}>{conflict.type}: {conflict.reason}</span>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {!loading && tab === 'cron' && (
        <CronPanel onNotice={setNotice} onUnauthorized={handleAdminError} reauthVersion={reauthVersion} readOnly={!isAdmin} />
      )}

      {!loading && tab === 'audit' && (
        <AuditPanel onUnauthorized={handleAdminError} reauthVersion={reauthVersion} />
      )}

      {!loading && tab === 'password' && user && (
        <AccountsPanel
          user={user}
          onUserChange={(account) => { setUser(account); setUsername(account.username); }}
          onNotice={setNotice}
          onUnauthorized={handleAdminError}
          onSignedOut={clearAdminSession}
          reauthVersion={reauthVersion}
        />
      )}

      {sitePanelOpen && (
        <SidePanel
          title={editingSiteId ? t('editSiteTitle') : t('newSiteTitle')}
          closeDisabled={savingSite}
          onClose={() => {
            if (!savingSite) {
              setIconPickerOpen(false);
              setSitePanelOpen(false);
            }
          }}
        >
          <SiteForm
            draft={siteDraft}
            tags={tags}
            onChange={setSiteDraft}
            onSubmit={submitSite}
            onIconUpload={handleIconUpload}
            onFetchIcon={handleFetchIcon}
            onOpenIconPicker={() => setIconPickerOpen(true)}
            iconFetching={iconFetching}
            saving={savingSite}
          />
        </SidePanel>
      )}

      <IconPickerDialog
        open={sitePanelOpen && iconPickerOpen}
        currentIconValue={siteDraft.icon_value}
        siteTitle={siteDraft.title}
        backgroundColor={siteDraft.background_color}
        onSelect={(icon: IconLibraryItem) => {
          setSiteDraft((current) => ({
            ...current,
            icon_type: 'image',
            icon_value: icon.url
          }));
          setIconPickerOpen(false);
          setNotice(t('iconSelected'));
        }}
        onClose={() => setIconPickerOpen(false)}
        onUnauthorized={() => handleAdminError(new UnauthorizedError())}
        reauthVersion={reauthVersion}
      />

      {tagPanelOpen && (
        <SidePanel
          title={editingTagId ? t('editTagTitle') : t('newTagTitle')}
          closeDisabled={savingTag}
          onClose={() => {
            if (!savingTag) {
              setTagPanelOpen(false);
            }
          }}
        >
          <TagForm draft={tagDraft} onChange={setTagDraft} onSubmit={submitTag} saving={savingTag} />
        </SidePanel>
      )}

      {confirmRequest && (
        <ConfirmDialog
          title={confirmRequest.title}
          message={confirmRequest.message}
          confirmLabel={confirmRequest.confirmLabel}
          onCancel={() => setConfirmRequest(null)}
          onConfirm={() => {
            const { action } = confirmRequest;
            setConfirmRequest(null);
            action();
          }}
        />
      )}

      {reauthOpen && (
        <SessionExpiredLoginDialog
          username={reauthUsername}
          onUsernameChange={setReauthUsername}
          password={reauthPassword}
          error={reauthError}
          loggingIn={reauthenticating}
          onPasswordChange={(value) => {
            setReauthPassword(value);
            if (reauthError) {
              setReauthError('');
            }
          }}
          onSubmit={submitReauth}
          onGoHome={() => {
            reauthOpenRef.current = false;
            setReauthOpen(false);
            if (onNavigate) {
              onNavigate('/');
            } else {
              window.location.href = '/';
            }
          }}
        />
      )}
    </main>
  );
}

function SessionExpiredLoginDialog({
  username,
  onUsernameChange,
  password,
  error,
  loggingIn,
  onPasswordChange,
  onSubmit,
  onGoHome
}: {
  username: string;
  onUsernameChange: (value: string) => void;
  password: string;
  error: string;
  loggingIn: boolean;
  onPasswordChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onGoHome: () => void;
}) {
  const { t } = usePreferences();
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  useBodyScrollLock(true);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    passwordInputRef.current?.focus();
    return () => previousFocus?.focus();
  }, []);

  return (
    <div className="reauth-backdrop" role="presentation">
      <form
        className="reauth-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reauth-dialog-title"
        onSubmit={onSubmit}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          if (event.key === 'Tab') {
            const controls = Array.from(
              event.currentTarget.querySelectorAll<HTMLElement>('button, input, [href], [tabindex]')
            ).filter((element) => !element.matches(':disabled') && element.tabIndex >= 0 && element.getClientRects().length > 0);
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <div className="reauth-header">
          <span className="reauth-mark" aria-hidden="true">
            <Shield size={22} aria-hidden="true" />
          </span>
          <div className="reauth-heading">
            <h2 id="reauth-dialog-title">{t('sessionExpiredTitle')}</h2>
            <p>{t('sessionExpiredModalNote')}</p>
          </div>
        </div>
        <label>
          <span>{t('username')}</span>
          <input value={username} onChange={(event) => onUsernameChange(event.target.value)} autoComplete="username" maxLength={64} required />
        </label>
        <label>
          <span>{t('password')}</span>
          <input
            ref={passwordInputRef}
            type="password"
            value={password}
            onChange={(event) => onPasswordChange(event.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <div className="reauth-actions">
          <button className="confirm-cancel" type="button" onClick={onGoHome} disabled={loggingIn}>
            {t('visitorHome')}
          </button>
          <button className="primary-button" type="submit" disabled={loggingIn}>
            {loggingIn ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <LogIn size={17} aria-hidden="true" />}
            {loggingIn ? t('checkingSession') : t('reloginSubmit')}
          </button>
        </div>
      </form>
    </div>
  );
}

function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onCancel,
  onConfirm
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = usePreferences();
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  useBodyScrollLock(true);

  useEffect(() => {
    cancelRef.current?.focus();

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCancel();
      }
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onCancel]);

  return (
    <div className="confirm-backdrop" onClick={onCancel} role="presentation">
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="confirm-icon" aria-hidden="true">
          <Trash2 size={21} aria-hidden="true" />
        </span>
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="confirm-actions">
          <button className="confirm-cancel" type="button" ref={cancelRef} onClick={onCancel}>
            {t('cancel')}
          </button>
          <button className="confirm-danger-button" type="button" onClick={onConfirm}>
            <Trash2 size={16} aria-hidden="true" />
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) {
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [active]);
}

function MobileAdminMenu({
  open,
  onClose,
  onHome,
  onLogout
}: {
  open: boolean;
  onClose: () => void;
  onHome: () => void;
  onLogout: () => void;
}) {
  const { t } = usePreferences();
  useBodyScrollLock(open);
  if (!open) {
    return null;
  }

  return (
    <div className="mobile-sheet-backdrop" onClick={onClose}>
      <section className="mobile-sheet mobile-admin-menu" onClick={(event) => event.stopPropagation()}>
        <header>
          <h2>{t('adminQuickMenu')}</h2>
          <button type="button" onClick={onClose} title={t('close')}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <PreferenceControls />
        <div className="mobile-sheet-actions">
          <button type="button" onClick={onHome}>
            {t('visitorHome')}
          </button>
          <button type="button" onClick={onLogout}>
            <LogOut size={17} aria-hidden="true" />
            {t('logout')}
          </button>
        </div>
      </section>
    </div>
  );
}

function MobileActionMenu({
  open,
  title,
  children,
  onClose
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const { t } = usePreferences();
  useBodyScrollLock(open);
  if (!open) {
    return null;
  }

  return (
    <div className="mobile-sheet-backdrop" onClick={onClose}>
      <section className="mobile-sheet mobile-action-menu" onClick={(event) => event.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose} title={t('close')}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="mobile-sheet-actions">
          {children}
        </div>
      </section>
    </div>
  );
}

function AdminListControls({
  search,
  onSearchChange,
  tags,
  tagFilterId,
  onTagFilterChange,
  favoriteFilter,
  onFavoriteFilterChange,
  mode
}: {
  search: string;
  onSearchChange: (value: string) => void;
  tags: Tag[];
  tagFilterId: string;
  onTagFilterChange: (value: string) => void;
  favoriteFilter: FavoriteFilter;
  onFavoriteFilterChange: (value: FavoriteFilter) => void;
  mode: 'sites' | 'tags';
}) {
  const { t } = usePreferences();

  return (
    <div className="admin-list-controls">
      <label className="admin-search-field">
        <Search size={17} aria-hidden="true" />
        <input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={t('adminSearchPlaceholder')}
          aria-label={t('adminSearch')}
        />
      </label>
      {mode === 'sites' && (
        <div className="admin-filter-row">
          <label className="admin-filter-select">
            <Tags size={16} aria-hidden="true" />
            <select value={tagFilterId} onChange={(event) => onTagFilterChange(event.target.value)} aria-label={t('tagFilter')}>
              <option value="all">{t('allTags')}</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>{tag.name}</option>
              ))}
            </select>
          </label>
          <button
            className={favoriteFilter === 'favorites' ? 'active' : undefined}
            type="button"
            onClick={() => onFavoriteFilterChange(favoriteFilter === 'favorites' ? 'all' : 'favorites')}
          >
            {favoriteFilter === 'favorites' ? t('favoritesOnly') : t('allSitesFilter')}
          </button>
        </div>
      )}
    </div>
  );
}

function MobileSiteCard({
  site,
  selected,
  selectionMode,
  sortMode,
  duplicating,
  duplicateDisabled,
  canMoveUp,
  canMoveDown,
  onToggleSelection,
  onDuplicate,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown
}: {
  site: Site;
  selected: boolean;
  selectionMode: boolean;
  sortMode: boolean;
  duplicating: boolean;
  duplicateDisabled: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggleSelection: () => void;
  onDuplicate: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const { t } = usePreferences();

  return (
    <article className={selected ? 'mobile-admin-card selected' : 'mobile-admin-card'}>
      <div className="mobile-card-head">
        {(selectionMode || selected) && (
          <label className="mobile-select-box">
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggleSelection}
              aria-label={t('selectSite', { title: site.title })}
            />
          </label>
        )}
        <div className="mobile-card-title">
          <strong>{site.title}</strong>
          <span>{site.default_url}</span>
        </div>
        <div className="row-actions mobile-row-actions">
          <button
            type="button"
            onClick={onDuplicate}
            disabled={duplicateDisabled}
            title={t('copySite')}
            aria-label={`${t('copySite')} ${site.title}`}
          >
            {duplicating ? (
              <Loader2 className="spin" size={16} aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}
          </button>
          <button type="button" onClick={onEdit} title={t('editSite')}>
            <Pencil size={16} aria-hidden="true" />
          </button>
          <button className="row-danger" type="button" onClick={onDelete} title={t('deleteSite')}>
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      {site.description && <p className="mobile-card-description">{site.description}</p>}
      <div className="mobile-card-meta">
        <span className={site.is_enabled ? 'status-pill active' : 'status-pill'}>
          {site.is_enabled ? t('enabledStatus') : t('siteDisabled')}
        </span>
        <span className="status-pill">{site.open_method === 'current_window' ? t('currentTab') : t('newTab')}</span>
        <span className={site.is_favorite ? 'status-pill favorite-pill active' : 'status-pill favorite-pill'}>
          {site.is_favorite ? t('favorite') : t('no')}
        </span>
        <span className="status-pill">{t('sort')}: {site.sort_order}</span>
      </div>
      <div className="table-tags mobile-card-tags">
        {site.tags.length > 0 ? (
          site.tags.map((tag) => (
            <span className="table-tag" key={tag.id}>{tag.name}</span>
          ))
        ) : (
          <span className="table-tag muted">{t('uncategorized')}</span>
        )}
      </div>
      {sortMode && (
        <div className="mobile-sort-controls">
          <button type="button" onClick={onMoveUp} disabled={!canMoveUp}>
            <ArrowUp size={16} aria-hidden="true" />
            {t('moveUp')}
          </button>
          <button type="button" onClick={onMoveDown} disabled={!canMoveDown}>
            <ArrowDown size={16} aria-hidden="true" />
            {t('moveDown')}
          </button>
        </div>
      )}
    </article>
  );
}

function MobileTagCard({
  tag,
  sortMode,
  canMoveUp,
  canMoveDown,
  onSetDefault,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown
}: {
  tag: Tag;
  sortMode: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSetDefault: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const { t } = usePreferences();

  return (
    <article className="mobile-admin-card">
      <div className="mobile-card-head">
        <div className="mobile-card-title">
          <strong>
            <span className="color-swatch" style={{ background: tag.color || '#6366f1' }} />
            {tag.name}
          </strong>
          <span>{tag.icon || t('noIcon')}</span>
        </div>
        <div className="row-actions mobile-row-actions">
          {!tag.is_default && (
            <button type="button" onClick={onSetDefault} title={t('setDefault')}>
              <Check size={16} aria-hidden="true" />
            </button>
          )}
          <button type="button" onClick={onEdit} title={t('editTag')}>
            <Pencil size={16} aria-hidden="true" />
          </button>
          <button className="row-danger" type="button" onClick={onDelete} title={t('deleteTag')}>
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="mobile-card-meta">
        <span className={tag.is_enabled ? 'status-pill active' : 'status-pill'}>
          {tag.is_default ? t('defaultStatus') : tag.is_enabled ? t('enabledStatus') : t('disabledStatus')}
        </span>
        <span className="status-pill">{t('siteCount')}: {tag.site_count}</span>
        <span className="status-pill">{t('sort')}: {tag.sort_order}</span>
      </div>
      {sortMode && (
        <div className="mobile-sort-controls">
          <button type="button" onClick={onMoveUp} disabled={!canMoveUp}>
            <ArrowUp size={16} aria-hidden="true" />
            {t('moveUp')}
          </button>
          <button type="button" onClick={onMoveDown} disabled={!canMoveDown}>
            <ArrowDown size={16} aria-hidden="true" />
            {t('moveDown')}
          </button>
        </div>
      )}
    </article>
  );
}

function MobileBatchDock({
  tags,
  selectedTagCount,
  selectedSiteCount,
  onOpenTags,
  onAdd,
  onRemove,
  onDelete,
  onClear
}: {
  tags: Tag[];
  selectedTagCount: number;
  selectedSiteCount: number;
  onOpenTags: () => void;
  onAdd: () => void;
  onRemove: () => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  const { t } = usePreferences();
  if (selectedSiteCount === 0) {
    return null;
  }

  return (
    <div className="mobile-batch-dock">
      <div className="mobile-batch-summary">
        <strong>{t('selectedCount', { count: selectedSiteCount })}</strong>
        <span>{selectedTagCount > 0 ? t('selectedTagsCount', { count: selectedTagCount }) : t('chooseBatchTags')}</span>
      </div>
      <div className="mobile-batch-actions">
        <button type="button" onClick={onOpenTags} disabled={tags.length === 0}>
          <Tags size={16} aria-hidden="true" />
          {t('selectBatchTags')}
        </button>
        <button type="button" onClick={onAdd} disabled={selectedTagCount === 0}>{t('batchAddTag')}</button>
        <button type="button" onClick={onRemove} disabled={selectedTagCount === 0}>{t('batchRemoveTag')}</button>
        <button className="row-danger" type="button" onClick={onDelete}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
        <button type="button" onClick={onClear}>{t('clearSelection')}</button>
      </div>
    </div>
  );
}

function MobileTagSheet({
  open,
  tags,
  selected,
  onToggle,
  onClose
}: {
  open: boolean;
  tags: Tag[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onClose: () => void;
}) {
  const { t } = usePreferences();
  useBodyScrollLock(open);
  if (!open) {
    return null;
  }

  return (
    <div className="mobile-sheet-backdrop" onClick={onClose}>
      <section className="mobile-sheet" onClick={(event) => event.stopPropagation()}>
        <header>
          <h2>{t('batchTagSheetTitle')}</h2>
          <button type="button" onClick={onClose} title={t('close')}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="checkbox-list mobile-sheet-options">
          {tags.map((tag) => (
            <label key={tag.id}>
              <input type="checkbox" checked={selected.has(tag.id)} onChange={() => onToggle(tag.id)} />
              <span>{tag.name}</span>
            </label>
          ))}
        </div>
        <button className="primary-button" type="button" onClick={onClose}>{t('done')}</button>
      </section>
    </div>
  );
}

function AdminTabButton({
  active,
  icon: Icon,
  label,
  mobileLabel,
  onClick
}: {
  active: boolean;
  icon: typeof Settings;
  label: string;
  mobileLabel: string;
  onClick: () => void;
}) {
  return (
    <button className={active ? 'admin-tab active' : 'admin-tab'} type="button" onClick={onClick}>
      <Icon size={17} aria-hidden="true" />
      <span className="admin-tab-label">{label}</span>
      <span className="admin-tab-mobile-label">{mobileLabel}</span>
    </button>
  );
}

function BatchTagBar({
  tags,
  selected,
  selectedSiteCount,
  onToggle,
  onAdd,
  onRemove
}: {
  tags: Tag[];
  selected: Set<string>;
  selectedSiteCount: number;
  onToggle: (id: string) => void;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const { t } = usePreferences();
  const actionDisabled = selectedSiteCount === 0 || selected.size === 0;
  if (selectedSiteCount === 0) {
    return null;
  }

  return (
    <div className="batch-bar desktop-only">
      <div className="batch-summary">{t('selectedCount', { count: selectedSiteCount })}</div>
      <div className="checkbox-list compact">
        {tags.map((tag) => (
          <label key={tag.id}>
            <input type="checkbox" checked={selected.has(tag.id)} onChange={() => onToggle(tag.id)} />
            <span>{tag.name}</span>
          </label>
        ))}
      </div>
      <button type="button" onClick={onAdd} disabled={actionDisabled}>{t('batchAddTag')}</button>
      <button type="button" onClick={onRemove} disabled={actionDisabled}>{t('batchRemoveTag')}</button>
    </div>
  );
}

function SidePanel({
  title,
  children,
  closeDisabled = false,
  onClose
}: {
  title: string;
  children: ReactNode;
  closeDisabled?: boolean;
  onClose: () => void;
}) {
  const { t } = usePreferences();
  useBodyScrollLock(true);
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus();
    return () => previousFocus?.focus();
  }, []);

  return (
    <div className="panel-backdrop">
      <aside className="side-panel" ref={panelRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={(event) => {
        if (event.key === 'Escape' && !closeDisabled) {
          event.preventDefault();
          onClose();
        }
        if (event.key === 'Tab') {
          // 将键盘焦点留在抽屉中，避免误操作被遮挡的列表。
          const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button, input, select, textarea, summary, [href], [tabindex]'))
            .filter((element) => !element.matches(':disabled') && element.tabIndex >= 0 && element.getClientRects().length > 0);
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panelRef.current)) {
            event.preventDefault();
            first?.focus();
          }
        }
      }}>
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose} disabled={closeDisabled} title={t('close')}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        {children}
      </aside>
    </div>
  );
}

function SiteForm({
  draft,
  tags,
  onChange,
  onSubmit,
  onIconUpload,
  onFetchIcon,
  onOpenIconPicker,
  iconFetching,
  saving
}: {
  draft: SiteSaveReq;
  tags: Tag[];
  onChange: (draft: SiteSaveReq) => void;
  onSubmit: (event: FormEvent) => void;
  onIconUpload: (event: ChangeEvent<HTMLInputElement>) => void;
  onFetchIcon: () => void;
  onOpenIconPicker: () => void;
  iconFetching: boolean;
  saving: boolean;
}) {
  const { t } = usePreferences();
  const [iconBroken, setIconBroken] = useState(false);

  function patch(next: Partial<SiteSaveReq>) {
    onChange({ ...draft, ...next });
  }

  function toggleTag(id: string) {
    patch({
      tag_ids: draft.tag_ids.includes(id) ? draft.tag_ids.filter((item) => item !== id) : [...draft.tag_ids, id]
    });
  }

  return (
    <form className="admin-form site-form" onSubmit={onSubmit}>
      <div className="site-form-body">
        <fieldset className="form-section">
          <legend><Globe size={17} aria-hidden="true" />{t('basicInformation')}</legend>
          <div className="site-section-fields">
            <label>
              <span>{t('title')}</span>
              <input value={draft.title} onChange={(event) => patch({ title: event.target.value })} required />
            </label>
            <label>
              <span>{t('defaultURL')}</span>
              <input value={draft.default_url} onChange={(event) => patch({ default_url: event.target.value })} required />
            </label>
            <label>
              <span>{t('lanURL')}</span>
              <input value={draft.lan_url} onChange={(event) => patch({ lan_url: event.target.value })} />
            </label>
            <label className="site-description-field">
              <span>{t('description')}</span>
              <textarea value={draft.description} onChange={(event) => patch({ description: event.target.value })} rows={3} />
            </label>
          </div>
        </fieldset>
        <fieldset className="form-section">
          <legend><Settings size={17} aria-hidden="true" />{t('displayAndTags')}</legend>
          <div className="site-section-fields">
            <label>
              <span>{t('openMethod')}</span>
              <select value={draft.open_method} onChange={(event) => patch({ open_method: event.target.value })}>
                <option value="new_window">{t('newWindow')}</option>
                <option value="current_window">{t('currentWindow')}</option>
              </select>
            </label>
            <label className="site-enabled-control">
              <span className="site-enabled-copy">
                <span>{t('siteEnabled')}</span>
                <span className="field-hint" id="site-enabled-hint">{t('siteEnabledHint')}</span>
              </span>
              <input type="checkbox" role="switch" aria-label={t('siteEnabled')} aria-describedby="site-enabled-hint" checked={draft.is_enabled} onChange={(event) => patch({ is_enabled: event.target.checked })} />
            </label>
            <div className="site-display-options">
              <label>
                <input type="checkbox" checked={draft.only_name} onChange={(event) => patch({ only_name: event.target.checked })} />
                <span className="site-option-mark" aria-hidden="true"><Check size={12} /></span>
                <span>{t('onlyName')}</span>
              </label>
              <label>
                <input type="checkbox" checked={draft.is_favorite} onChange={(event) => patch({ is_favorite: event.target.checked })} />
                <Heart size={16} aria-hidden="true" />
                <span>{t('favorite')}</span>
              </label>
            </div>
            <div className="site-tag-group" role="group" aria-label={t('tagsTab')}>
              <div className="site-tag-heading">
                <span>{t('tagsTab')}</span>
                <span>{t('selectedTagsCount', { count: draft.tag_ids.length })}</span>
              </div>
              <div className="site-tag-options">
                {tags.map((tag) => (
                  <label key={tag.id}>
                    <input type="checkbox" checked={draft.tag_ids.includes(tag.id)} onChange={() => toggleTag(tag.id)} />
                    <span className="site-option-mark" aria-hidden="true"><Check size={12} /></span>
                    <span>{tag.name}</span>
                  </label>
                ))}
                {tags.length === 0 && <p className="field-hint">{t('noTags')}</p>}
              </div>
            </div>
          </div>
        </fieldset>
        <details className="form-advanced">
          <summary>
            <span><Settings size={17} aria-hidden="true" />{t('iconAndAdvanced')}</span>
            <span className="form-advanced-preview" aria-hidden="true">
              <SiteIconPreview
                title={draft.title}
                iconType={draft.icon_type}
                iconValue={draft.icon_value}
                backgroundColor={draft.background_color}
                size="sm"
              />
            </span>
          </summary>
          <div className="form-section">
            <div className="icon-preview-card">
              <SiteIconPreview
                title={draft.title}
                iconType={draft.icon_type}
                iconValue={draft.icon_value}
                backgroundColor={draft.background_color}
                size="lg"
                onImageStatusChange={setIconBroken}
              />
              <div className="icon-preview-copy">
                <span className="icon-preview-label">{t('iconPreview')}</span>
                <strong className="icon-preview-title">{draft.title.trim() || t('newSiteTitle')}</strong>
                <span className={`icon-preview-meta${iconBroken ? ' is-broken' : ''}`}>
                  {iconBroken
                    ? t('iconPreviewBroken')
                    : draft.icon_type === 'image'
                      ? t('imageIcon')
                      : draft.icon_type === 'online'
                        ? t('onlineIcon')
                        : t('textIcon')}
                  {!iconBroken && draft.icon_value.trim() ? ` · ${draft.icon_value.trim()}` : ''}
                </span>
              </div>
              {(draft.icon_type !== 'text' || draft.icon_value.trim() !== '') && (
                <button
                  type="button"
                  className="icon-preview-reset"
                  onClick={() => patch({ icon_type: 'text', icon_value: '' })}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  {t('iconResetToText')}
                </button>
              )}
            </div>
            <div className="form-grid form-grid-three">
              <label>
                <span>{t('sort')}</span>
                <input type="number" value={draft.sort_order} onChange={(event) => patch({ sort_order: Number(event.target.value) })} />
              </label>
              <label>
                <span>{t('iconType')}</span>
                <select value={draft.icon_type} onChange={(event) => patch({ icon_type: event.target.value })}>
                  <option value="text">{t('textIcon')}</option>
                  <option value="image">{t('imageIcon')}</option>
                  <option value="online">{t('onlineIcon')}</option>
                </select>
              </label>
              <label>
                <span>{t('backgroundColor')}</span>
                <input value={draft.background_color} onChange={(event) => patch({ background_color: event.target.value })} />
              </label>
            </div>
            <div className="form-grid icon-field-row">
              <label>
                <span>{t('iconValue')}</span>
                <input value={draft.icon_value} onChange={(event) => patch({ icon_value: event.target.value })} />
              </label>
              <div className="icon-actions">
                <button type="button" onClick={onFetchIcon} disabled={iconFetching || !draft.default_url.trim()}>
                  <RefreshCw className={iconFetching ? 'spin' : ''} size={17} aria-hidden="true" />
                  {iconFetching ? t('fetching') : t('fetchFromWebsite')}
                </button>
                <label className="file-button inline-file">
                  <Upload size={17} aria-hidden="true" />
                  {t('uploadIcon')}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/gif,image/webp,image/x-icon,image/svg+xml,.svg"
                    onChange={onIconUpload}
                  />
                </label>
                <button type="button" onClick={onOpenIconPicker} disabled={iconFetching}>
                  <Images size={17} aria-hidden="true" />
                  {t('chooseExistingIcon')}
                </button>
              </div>
            </div>
          </div>
        </details>
      </div>
      <div className="form-submit-footer">
        <button className="primary-button" type="submit" disabled={saving || iconFetching}>
          {saving ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
          {saving ? t('saving') : t('saveSite')}
        </button>
      </div>
    </form>
  );
}

function TagForm({
  draft,
  onChange,
  onSubmit,
  saving
}: {
  draft: TagSaveReq;
  onChange: (draft: TagSaveReq) => void;
  onSubmit: (event: FormEvent) => void;
  saving: boolean;
}) {
  const { t } = usePreferences();

  function patch(next: Partial<TagSaveReq>) {
    onChange({ ...draft, ...next });
  }

  return (
    <form className="admin-form" onSubmit={onSubmit}>
      <label>
        <span>{t('name')}</span>
        <input value={draft.name} onChange={(event) => patch({ name: event.target.value })} required />
      </label>
      <label>
        <span>{t('icon')}</span>
        <input value={draft.icon} onChange={(event) => patch({ icon: event.target.value })} />
      </label>
      <div className="form-grid">
        <label>
          <span>{t('color')}</span>
          <input type="color" value={draft.color || '#6366f1'} onChange={(event) => patch({ color: event.target.value })} />
        </label>
        <label>
          <span>{t('sort')}</span>
          <input type="number" value={draft.sort_order} onChange={(event) => patch({ sort_order: Number(event.target.value) })} />
        </label>
      </div>
      <label className="checkbox-line">
        <input type="checkbox" checked={draft.is_enabled} onChange={(event) => patch({ is_enabled: event.target.checked })} />
        <span>{t('enabled')}</span>
      </label>
      <button className="primary-button" type="submit" disabled={saving}>
        {saving ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
        {saving ? t('saving') : t('saveTag')}
      </button>
    </form>
  );
}

function AdminState({ text }: { text: string }) {
  return (
    <div className="admin-state">
      <span>{text}</span>
    </div>
  );
}

function toOrderItems(values: Record<string, number>): OrderItem[] {
  return Object.entries(values).map(([id, sortOrder]) => ({ id, sort_order: Number(sortOrder) }));
}

function buildSequentialOrder<T extends { id: string }>(items: T[]): Record<string, number> {
  return Object.fromEntries(items.map((item, index) => [item.id, (index + 1) * 10]));
}

function swapItemsById<T extends { id: string }>(items: T[], sourceId: string, targetId: string): T[] {
  const sourceIndex = items.findIndex((item) => item.id === sourceId);
  const targetIndex = items.findIndex((item) => item.id === targetId);
  if (sourceIndex < 0 || targetIndex < 0) {
    return items;
  }

  const next = [...items];
  [next[sourceIndex], next[targetIndex]] = [next[targetIndex], next[sourceIndex]];
  return next;
}

function moveItemRelative<T extends { id: string }>(
  items: T[],
  sourceId: string,
  targetId: string,
  position: 'before' | 'after'
): T[] {
  const sourceIndex = items.findIndex((item) => item.id === sourceId);
  const targetIndex = items.findIndex((item) => item.id === targetId);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) {
    return items;
  }

  const next = [...items];
  const [source] = next.splice(sourceIndex, 1);
  const adjustedTarget = next.findIndex((item) => item.id === targetId);
  const insertIndex = position === 'after' ? adjustedTarget + 1 : adjustedTarget;
  next.splice(insertIndex, 0, source);
  return next;
}
