import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, m } from 'framer-motion';
import { Utensils } from 'lucide-react';
import { useCartActions } from '../context/useCart';
import { useMenu } from '../context/useMenu';
import { useLang } from '../lib/businessHours';
import { usePageMeta } from '../lib/seo';
import { DURATION } from '../lib/motion';
import { useAddedFlash } from '../hooks/useAddedFlash';
import PageHeader from '../components/ui/PageHeader';
import { Reveal } from '../components/ui/Reveal';
import MenuGrid from '../components/menu/MenuGrid';
import MenuFilterBar from '../components/menu/MenuFilterBar';
import SpecialOrders from '../components/menu/SpecialOrders';
import MenuAccordion from '../components/menu/MenuAccordion';
import { pickLocale } from '../data/menu';
import { CATEGORY_ICONS } from '../components/menu/categoryIcons';

/** @import { CategoryId, MenuItem } from '../types' */
/** @import { MenuFilter, MenuFilterId } from '../components/menu/MenuFilterBar' */

/** Filter labels for the built-in categories; other categories use their own name. */
const FILTER_LABEL_KEYS = /** @type {Record<string, string>} */ ({
  dumplings: 'pages.menu.dumplings',
  mala: 'pages.menu.mala',
  noodles: 'pages.menu.noodles',
});

export default function Menu() {
  const { t } = useTranslation();
  const { addItem } = useCartActions();
  const { items, categories } = useMenu();
  const language = useLang();
  const [filter, setFilter] = useState(/** @type {MenuFilterId} */ ('all'));
  const [addedId, onAdd] = useAddedFlash(addItem);
  usePageMeta('menu', { path: '/menu' });

  const itemsByCategory = useMemo(() => {
    /** @type {Map<CategoryId, MenuItem[]>} */
    const groups = new Map(categories.map(({ id }) => [id, []]));
    for (const item of items) groups.get(item.category)?.push(item);
    return groups;
  }, [items, categories]);

  /** @type {MenuFilter[]} */
  const filters = [
    { id: 'all', label: t('pages.menu.all') },
    ...categories.map(({ id, title }) => {
      const key = FILTER_LABEL_KEYS[id];
      return { id, label: key ? t(key) : pickLocale(title, language) };
    }),
  ];

  // A category can disappear when the live menu arrives; fall back to "All".
  const active = filter === 'all' || itemsByCategory.has(filter) ? filter : 'all';
  const activeItems = active === 'all' ? items : (itemsByCategory.get(active) ?? []);

  return (
    <section className="bg-ivory">
      <PageHeader kicker={t('pages.menu.kicker')} title={t('pages.menu.title')} subtitle={t('pages.menu.subtitle')} />

      <Reveal distance={40}>
        <MenuAccordion />
      </Reveal>

      <MenuFilterBar filters={filters} active={active} onChange={setFilter} count={activeItems.length} />

      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28 lg:px-8">
        <AnimatePresence mode="wait" initial={false}>
          <m.div key={active} initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: DURATION.ui } }}>
            {active === 'all' ? (
              <div className="space-y-20 md:space-y-28">
                {categories.map(({ id, title, caption }) => {
                  const Icon = CATEGORY_ICONS[id] ?? Utensils;
                  return (
                    <section key={id} aria-labelledby={`menu-${id}`}>
                      <div className="mb-8 flex items-end gap-4">
                        <div>
                          <div className="flex items-center gap-3">
                            <span className="grid h-11 w-11 place-items-center rounded-full bg-butter text-ink-950 ring-4 ring-butter-100">
                              <Icon className="h-5 w-5" strokeWidth={1.5} />
                            </span>
                            <h2
                              id={`menu-${id}`}
                              className="font-display text-3xl font-semibold text-ink-900 sm:text-4xl"
                            >
                              {pickLocale(title, language)}
                            </h2>
                          </div>
                          {pickLocale(caption, language) ? (
                            <p className="mt-2 leading-relaxed text-ink-500">{pickLocale(caption, language)}</p>
                          ) : null}
                        </div>
                        <span
                          aria-hidden="true"
                          className="mb-3 hidden h-px flex-1 bg-gradient-to-r from-butter-400 to-transparent md:block"
                        />
                      </div>
                      <MenuGrid
                        items={itemsByCategory.get(id) ?? []}
                        language={language}
                        addedId={addedId}
                        onAdd={onAdd}
                      />
                    </section>
                  );
                })}
              </div>
            ) : activeItems.length === 0 ? (
              <p className="py-20 text-center text-ink-500">{t('pages.menu.empty')}</p>
            ) : (
              <MenuGrid items={activeItems} language={language} addedId={addedId} onAdd={onAdd} />
            )}
          </m.div>
        </AnimatePresence>
      </div>

      <SpecialOrders />
    </section>
  );
}
