"use client";

import { useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { categoryLimits, slugFromName, type CategoryGroup } from "@/lib/category-tree";

type Draft = { uid: string; slug: string; nameZh: string; name: string; keys: string[]; isNew: boolean };
type GroupDraft = Draft & { children: Draft[] };

let counter = 0;
const uid = () => `n${++counter}`;
const toDraft = (item: { slug: string; nameZh: string; name: string; keys?: readonly string[] }): Draft => ({ uid: uid(), slug: item.slug, nameZh: item.nameZh, name: item.name, keys: [...(item.keys || [])], isNew: false });
const fromTree = (tree: readonly CategoryGroup[]): GroupDraft[] => tree.map((group) => ({ ...toDraft(group), children: group.children.map(toDraft) }));
const emptyDraft = (): Draft => ({ uid: uid(), slug: "", nameZh: "", name: "", keys: [], isNew: true });

function move<T>(list: T[], index: number, offset: number) {
  const target = index + offset;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function CategoryManager({ initialTree, counts, uncategorised }: { initialTree: CategoryGroup[]; counts: Record<string, number>; uncategorised: number }) {
  const { t } = useLanguage();
  const [groups, setGroups] = useState<GroupDraft[]>(() => fromTree(initialTree));
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const change = (next: GroupDraft[]) => { setGroups(next); setDirty(true); setNotice(null); };
  const patchGroup = (index: number, patch: Partial<Draft>) => change(groups.map((group, i) => i === index ? { ...group, ...patch } : group));
  const patchChild = (gi: number, ci: number, patch: Partial<Draft>) => change(groups.map((group, i) => i === gi ? { ...group, children: group.children.map((child, j) => j === ci ? { ...child, ...patch } : child) } : group));
  const productsIn = (group: GroupDraft) => group.children.reduce((sum, child) => sum + (counts[child.slug] || 0), 0);

  const removeGroup = (index: number) => {
    const group = groups[index];
    const n = productsIn(group);
    const warning = n > 0
      ? t(`“${group.nameZh || "未命名"}”下有 ${n} 个产品。删除后这些产品会显示在“其他产品”，需要重新分类。确定删除？`, `"${group.name || "Untitled"}" holds ${n} products. After deleting it they appear under Other Products until you re-categorise them. Delete?`)
      : t(`确定删除大类“${group.nameZh || "未命名"}”及其子类？`, `Delete "${group.name || "Untitled"}" and its subcategories?`);
    if (window.confirm(warning)) change(groups.filter((_, i) => i !== index));
  };
  const removeChild = (gi: number, ci: number) => {
    const child = groups[gi].children[ci];
    const n = counts[child.slug] || 0;
    const warning = n > 0
      ? t(`“${child.nameZh || "未命名"}”下有 ${n} 个产品。删除后这些产品会显示在“其他产品”，需要重新分类。确定删除？`, `"${child.name || "Untitled"}" holds ${n} products. After deleting it they appear under Other Products until you re-categorise them. Delete?`)
      : t(`确定删除子类“${child.nameZh || "未命名"}”？`, `Delete subcategory "${child.name || "Untitled"}"?`);
    if (window.confirm(warning)) change(groups.map((group, i) => i === gi ? { ...group, children: group.children.filter((_, j) => j !== ci) } : group));
  };
  const moveChild = (gi: number, ci: number, targetUid: string) => {
    const target = groups.findIndex((group) => group.uid === targetUid);
    if (target < 0 || target === gi) return;
    const child = groups[gi].children[ci];
    change(groups.map((group, i) => i === gi ? { ...group, children: group.children.filter((_, j) => j !== ci) } : i === target ? { ...group, children: [...group.children, child] } : group));
  };

  const save = async () => {
    setSaving(true); setNotice(null);
    try {
      const body = { tree: groups.map((group) => ({ slug: group.slug, nameZh: group.nameZh, name: group.name, keys: group.keys, children: group.children.map((child) => ({ slug: child.slug, nameZh: child.nameZh, name: child.name, keys: child.keys })) })) };
      const response = await fetch("/api/admin/categories", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setNotice({ kind: "error", text: result.error || t("保存失败，请稍后重试。", "Saving failed. Try again.") }); return; }
      setGroups(fromTree(result.tree as CategoryGroup[]));
      setDirty(false);
      setNotice({ kind: "ok", text: t("分类已保存，前台已更新。", "Categories saved. The website is updated.") });
    } catch {
      setNotice({ kind: "error", text: t("保存失败，请检查网络后重试。", "Saving failed. Check your connection and try again.") });
    } finally { setSaving(false); }
  };

  const addressField = (draft: Draft, onChange: (slug: string) => void, label: string) => (
    <label className="category-field category-field-slug">
      <span>{label}</span>
      <input className="field" value={draft.slug} readOnly={!draft.isNew} placeholder={slugFromName(draft.name) || "udp-sugars"} onChange={(event) => onChange(event.target.value.toLowerCase())} />
    </label>
  );

  return (
    <div className="category-manager">
      <div className="toolbar">
        <div>
          <h1>{t("分类管理", "Category management")}</h1>
          <p className="admin-subtitle">{t("管理产品的大类和子类。保存后，前台分类树、顶部菜单和后台的分类选择都会更新。", "Manage parent categories and subcategories. After saving, the website category tree, top menu and the admin category picker update.")}</p>
        </div>
        <button className="btn primary" type="button" disabled={saving || !dirty} onClick={save}>{saving ? t("保存中…", "Saving…") : t("保存分类", "Save categories")}</button>
      </div>
      {notice && <div className={`notice${notice.kind === "error" ? " error" : ""}`} role="status">{notice.text}</div>}
      {dirty && !notice && <p className="field-hint">{t("有未保存的修改。", "You have unsaved changes.")}</p>}
      <p className="field-hint">{t(`现有 ${uncategorised} 个产品未归入任何分类，它们显示在“其他产品”。地址（英文小写和连字符）用于网页链接，保存后不能再改，以免已收录的链接失效。`, `${uncategorised} products are not in any category and appear under Other Products. The address (lower-case letters and hyphens) is part of the page link; it cannot be changed after saving so indexed links keep working.`)}</p>

      {groups.map((group, gi) => (
        <section className="category-group" key={group.uid} aria-label={group.nameZh || t("新大类", "New parent category")}>
          <div className="category-row category-row-group">
            <label className="category-field"><span>{t("大类中文名", "Parent (Chinese)")}</span><input className="field" value={group.nameZh} onChange={(event) => patchGroup(gi, { nameZh: event.target.value })} /></label>
            <label className="category-field"><span>{t("大类英文名", "Parent (English)")}</span><input className="field" value={group.name} onChange={(event) => patchGroup(gi, { name: event.target.value })} /></label>
            {addressField(group, (slug) => patchGroup(gi, { slug }), t("网页地址", "Page address"))}
            <div className="category-actions">
              <span className="category-count">{t(`${productsIn(group)} 个产品`, `${productsIn(group)} products`)}</span>
              <button className="btn small" type="button" disabled={gi === 0} onClick={() => change(move(groups, gi, -1))} aria-label={t("上移", "Move up")}>↑</button>
              <button className="btn small" type="button" disabled={gi === groups.length - 1} onClick={() => change(move(groups, gi, 1))} aria-label={t("下移", "Move down")}>↓</button>
              <button className="btn small danger" type="button" onClick={() => removeGroup(gi)}>{t("删除", "Delete")}</button>
            </div>
          </div>
          <ul className="category-children">
            {group.children.map((child, ci) => (
              <li className="category-row" key={child.uid}>
                <label className="category-field"><span>{t("子类中文名", "Subcategory (Chinese)")}</span><input className="field" value={child.nameZh} onChange={(event) => patchChild(gi, ci, { nameZh: event.target.value })} /></label>
                <label className="category-field"><span>{t("子类英文名", "Subcategory (English)")}</span><input className="field" value={child.name} onChange={(event) => patchChild(gi, ci, { name: event.target.value })} /></label>
                {addressField(child, (slug) => patchChild(gi, ci, { slug }), t("网页地址", "Page address"))}
                <label className="category-field"><span>{t("所属大类", "Parent")}</span>
                  <select className="field" value={group.uid} onChange={(event) => moveChild(gi, ci, event.target.value)}>
                    {groups.map((option) => <option key={option.uid} value={option.uid}>{option.nameZh || t("新大类", "New parent category")}</option>)}
                  </select>
                </label>
                <div className="category-actions">
                  <span className="category-count">{t(`${counts[child.slug] || 0} 个产品`, `${counts[child.slug] || 0} products`)}</span>
                  <button className="btn small" type="button" disabled={ci === 0} onClick={() => change(groups.map((item, i) => i === gi ? { ...item, children: move(item.children, ci, -1) } : item))} aria-label={t("上移", "Move up")}>↑</button>
                  <button className="btn small" type="button" disabled={ci === group.children.length - 1} onClick={() => change(groups.map((item, i) => i === gi ? { ...item, children: move(item.children, ci, 1) } : item))} aria-label={t("下移", "Move down")}>↓</button>
                  <button className="btn small danger" type="button" onClick={() => removeChild(gi, ci)}>{t("删除", "Delete")}</button>
                </div>
              </li>
            ))}
          </ul>
          <button className="btn small" type="button" disabled={group.children.length >= categoryLimits.childrenPerGroup} onClick={() => patchGroup(gi, { children: [...group.children, emptyDraft()] } as Partial<Draft>)}>+ {t("添加子类", "Add subcategory")}</button>
        </section>
      ))}
      <button className="btn" type="button" disabled={groups.length >= categoryLimits.groups} onClick={() => change([...groups, { ...emptyDraft(), children: [] }])}>+ {t("添加大类", "Add parent category")}</button>
    </div>
  );
}
