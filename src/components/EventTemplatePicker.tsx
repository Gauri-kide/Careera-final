import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Globe,
  Laptop,
  Layers,
  MapPin,
  Search,
  Sparkles,
  Tag,
  Users,
  X,
} from 'lucide-react';
import {
  EVENT_TEMPLATES,
  EventTemplateItem,
  mapTemplateCategoryToAppCategory,
} from '../data/eventTemplates';
import { EventCategory } from '../types';

interface EventTemplatePickerProps {
  onSelectTemplate: (
    template: EventTemplateItem,
    appCategory: EventCategory,
    categoryName: string
  ) => void;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  currentTitle?: string;
}

export const EventTemplatePicker: React.FC<EventTemplatePickerProps> = ({
  onSelectTemplate,
  isOpen,
  onToggle,
  onClose,
  currentTitle,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [appliedTemplateTitle, setAppliedTemplateTitle] = useState<string | null>(null);

  const categories = useMemo(() => {
    return ['All', ...Object.keys(EVENT_TEMPLATES)];
  }, []);

  // Flatten templates with category information for global search and filtering
  const allTemplatesList = useMemo(() => {
    const list: Array<{
      categoryName: string;
      appCategory: EventCategory;
      template: EventTemplateItem;
    }> = [];

    Object.entries(EVENT_TEMPLATES).forEach(([catName, items]) => {
      const appCat = mapTemplateCategoryToAppCategory(catName);
      items.forEach((item) => {
        list.push({
          categoryName: catName,
          appCategory: appCat,
          template: item,
        });
      });
    });

    return list;
  }, []);

  const filteredTemplates = useMemo(() => {
    return allTemplatesList.filter(({ categoryName, template }) => {
      const matchesCat =
        selectedCategory === 'All' || categoryName === selectedCategory;
      if (!matchesCat) return false;

      if (!searchQuery.trim()) return true;
      const query = searchQuery.toLowerCase().trim();
      const matchTitle = template.title.toLowerCase().includes(query);
      const matchDesc = template.description.toLowerCase().includes(query);
      const matchTags = template.tags.some((t) => t.toLowerCase().includes(query));
      const matchMode = template.mode.toLowerCase().includes(query);

      return matchTitle || matchDesc || matchTags || matchMode;
    });
  }, [allTemplatesList, selectedCategory, searchQuery]);

  const handleApply = (
    template: EventTemplateItem,
    appCategory: EventCategory,
    categoryName: string
  ) => {
    setAppliedTemplateTitle(template.title);
    onSelectTemplate(template, appCategory, categoryName);
    onClose();
  };

  const getModeBadge = (mode: EventTemplateItem['mode']) => {
    switch (mode) {
      case 'offline':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
            <MapPin className="h-2.5 w-2.5" />
            Offline Campus
          </span>
        );
      case 'online':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-800 border border-blue-200">
            <Globe className="h-2.5 w-2.5" />
            Online Webinar
          </span>
        );
      case 'hybrid':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-800 border border-purple-200">
            <Laptop className="h-2.5 w-2.5" />
            Hybrid (In-Person & Live)
          </span>
        );
    }
  };

  return (
    <div className="rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-slate-50 p-4 transition-all shadow-xs">
      {/* Top Banner / Toggle Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <div className="rounded-lg bg-blue-600 p-2 text-white shadow-xs shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Pre-Configured Event Templates
              </h3>
              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                {allTemplatesList.length} Templates
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Quickly populate verified titles, technical curriculum descriptions, tags, capacity, fee, and UPI QR code.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {appliedTemplateTitle && (
            <span className="hidden md:inline-flex items-center gap-1 rounded-md bg-emerald-100 border border-emerald-300 px-2 py-1 text-[11px] font-semibold text-emerald-800">
              <Check className="h-3 w-3" />
              Applied: {appliedTemplateTitle.slice(0, 20)}...
            </span>
          )}
          <button
            type="button"
            onClick={onToggle}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors shadow-xs ${
              isOpen
                ? 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{isOpen ? 'Close Templates Drawer' : 'Browse Templates'}</span>
            {isOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Expanded Templates Drawer */}
      {isOpen && (
        <div className="mt-4 border-t border-blue-200/80 pt-4 space-y-4">
          {/* Search bar & Category filters */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search templates (e.g., PyTorch, React, Spark, AWS, Flutter, CTF, Figma, ROS 2)..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Category tabs */}
            <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
              {categories.map((cat) => {
                const isActive = selectedCategory === cat;
                const count =
                  cat === 'All'
                    ? allTemplatesList.length
                    : EVENT_TEMPLATES[cat]?.length || 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Template Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 max-h-[460px] overflow-y-auto pr-1">
            {filteredTemplates.length === 0 ? (
              <div className="col-span-full rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                No event templates matched your search query "{searchQuery}". Try searching for other topics like "AI", "Web", "Cloud", "Mobile", or "Security".
              </div>
            ) : (
              filteredTemplates.map(({ categoryName, appCategory, template }) => {
                const isCurrentActive =
                  currentTitle && currentTitle.trim() === template.title.trim();

                return (
                  <div
                    key={template.title}
                    className={`flex flex-col justify-between rounded-lg border p-4 bg-white transition-all hover:shadow-md ${
                      isCurrentActive
                        ? 'border-blue-500 ring-2 ring-blue-200 bg-blue-50/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {/* Top Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {categoryName}
                        </span>
                        {getModeBadge(template.mode)}
                      </div>

                      {/* Title */}
                      <h4 className="text-xs font-bold text-slate-900 leading-snug line-clamp-2">
                        {template.title}
                      </h4>

                      {/* Description excerpt */}
                      <p className="text-[11px] text-slate-600 line-clamp-3 leading-relaxed">
                        {template.description}
                      </p>

                      {/* Tag Pills */}
                      <div className="flex flex-wrap gap-1 pt-1">
                        {template.tags.slice(0, 4).map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-mono text-slate-600"
                          >
                            <Tag className="h-2 w-2 text-slate-400" />
                            {tag}
                          </span>
                        ))}
                        {template.tags.length > 4 && (
                          <span className="text-[9px] font-mono text-slate-400 self-center">
                            +{template.tags.length - 4}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Footer with Capacity, Fee, and Apply Button */}
                    <div className="mt-3.5 border-t border-slate-100 pt-2.5 flex items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1 text-[10px] text-slate-500 font-medium">
                          <Users className="h-3 w-3 text-slate-400" />
                          <span>Cap: {template.capacity} seats</span>
                        </div>
                        <div className="text-xs font-bold font-mono text-emerald-700">
                          {template.fee === 0 ? 'Free Entry' : `₹${template.fee} Entry Fee`}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleApply(template, appCategory, categoryName)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          isCurrentActive
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-900 text-white hover:bg-blue-600'
                        }`}
                      >
                        {isCurrentActive ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Loaded</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3 w-3 text-blue-300" />
                            <span>Use Template</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
