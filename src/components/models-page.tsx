"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Plus, Edit2, Trash2, ChevronRight, Save, X, Upload, Sparkles, Loader2, ImageIcon, MapPin, Clock, Globe, Tag } from "lucide-react";

type DbModel = {
  id: string;
  name: string;
  avatar_url: string;
  style: string;
  platforms: string;
  strategy: string;
  notes: string;
  appearance: string;
  best_formats: string;
  avoid: string;
  location: string;
  timezone: string;
  photos: string;
  distinguishing_features: string;
  ethnicity_look: string;
  clothing_style: string;
  photo_quality_notes: string;
  primary_angle: string;
  secondary_angles: string;
  angle_backstory: string;
  angle_props: string;
  photo_descriptions: string;
  created_at: number;
  updated_at: number;
};

type Model = {
  id: string;
  name: string;
  avatar_url: string;
  style: string;
  platforms: string[];
  strategy: string;
  notes: string;
  appearance: string;
  best_formats: string;
  avoid: string;
  location: string;
  timezone: string;
  photos: string[];
  distinguishing_features: string;
  ethnicity_look: string;
  clothing_style: string;
  photo_quality_notes: string;
  primary_angle: string;
  secondary_angles: string[];
  angle_backstory: string;
  angle_props: string[];
  photo_descriptions: Record<string, string>;
};

function parseModel(row: DbModel): Model {
  let platforms: string[] = ["tiktok", "instagram"];
  try { platforms = JSON.parse(row.platforms); } catch { /* keep default */ }
  let photos: string[] = [];
  try { photos = JSON.parse(row.photos || "[]"); } catch { /* keep empty */ }
  let secondaryAngles: string[] = [];
  try { secondaryAngles = JSON.parse(row.secondary_angles || "[]"); } catch { /* keep empty */ }
  let angleProps: string[] = [];
  try { angleProps = JSON.parse(row.angle_props || "[]"); } catch { /* keep empty */ }
  let photoDescriptions: Record<string, string> = {};
  try { photoDescriptions = JSON.parse(row.photo_descriptions || "{}"); } catch { /* keep empty */ }
  return {
    id: row.id, name: row.name, avatar_url: row.avatar_url, style: row.style,
    platforms, strategy: row.strategy, notes: row.notes,
    appearance: row.appearance || "", best_formats: row.best_formats || "", avoid: row.avoid || "",
    location: row.location || "", timezone: row.timezone || "", photos,
    distinguishing_features: row.distinguishing_features || "",
    ethnicity_look: row.ethnicity_look || "",
    clothing_style: row.clothing_style || "",
    photo_quality_notes: row.photo_quality_notes || "",
    primary_angle: row.primary_angle || "",
    secondary_angles: secondaryAngles,
    angle_backstory: row.angle_backstory || "",
    angle_props: angleProps,
    photo_descriptions: photoDescriptions,
  };
}

export function ModelsPage() {
  const [models, setModels] = useState<Model[]>([]);
  const [selectedModel, setSelectedModel] = useState<Model | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newStyle, setNewStyle] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [editData, setEditData] = useState({
    name: "", style: "", strategy: "", notes: "", appearance: "", best_formats: "", avoid: "",
    location: "", timezone: "", distinguishing_features: "", ethnicity_look: "", clothing_style: "", photo_quality_notes: "",
    primary_angle: "", secondary_angles: "" as string, angle_backstory: "", angle_props: "" as string,
  });
  const [loaded, setLoaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [autofilling, setAutofilling] = useState(false);
  const [describing, setDescribing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);

  const loadModels = useCallback(async () => {
    try {
      const res = await fetch("/api/models");
      const rows = (await res.json()) as DbModel[];
      setModels(rows.map(parseModel));
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);

  useEffect(() => { loadModels(); }, [loadModels]);

  const createModel = async () => {
    if (!newName.trim()) return;
    try {
      const res = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName, style: newStyle }),
      });
      if (res.ok) {
        setNewName("");
        setNewStyle("");
        setShowCreate(false);
        await loadModels();
      }
    } catch { /* ignore */ }
  };

  const deleteModel = async (id: string) => {
    try {
      await fetch(`/api/models/${id}`, { method: "DELETE" });
      if (selectedModel?.id === id) setSelectedModel(null);
      await loadModels();
    } catch { /* ignore */ }
  };

  const startEdit = (model: Model) => {
    setEditMode(true);
    setEditData({
      name: model.name, style: model.style, strategy: model.strategy, notes: model.notes,
      appearance: model.appearance, best_formats: model.best_formats, avoid: model.avoid,
      location: model.location, timezone: model.timezone,
      distinguishing_features: model.distinguishing_features, ethnicity_look: model.ethnicity_look,
      clothing_style: model.clothing_style, photo_quality_notes: model.photo_quality_notes,
      primary_angle: model.primary_angle, secondary_angles: model.secondary_angles.join(", "),
      angle_backstory: model.angle_backstory, angle_props: model.angle_props.join(", "),
    });
  };

  const saveEdit = async () => {
    if (!selectedModel) return;
    try {
      const savePayload = {
        ...editData,
        secondary_angles: editData.secondary_angles ? editData.secondary_angles.split(",").map((s: string) => s.trim()).filter(Boolean) : [],
        angle_props: editData.angle_props ? editData.angle_props.split(",").map((s: string) => s.trim()).filter(Boolean) : [],
      };
      await fetch(`/api/models/${selectedModel.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(savePayload),
      });
      setEditMode(false);
      await loadModels();
      // update selected with properly typed data
      setSelectedModel((prev) => prev ? {
        ...prev,
        ...editData,
        secondary_angles: editData.secondary_angles ? editData.secondary_angles.split(",").map((s: string) => s.trim()).filter(Boolean) : [],
        angle_props: editData.angle_props ? editData.angle_props.split(",").map((s: string) => s.trim()).filter(Boolean) : [],
      } : null);
    } catch { /* ignore */ }
  };

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || !selectedModel) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(`/api/models/${selectedModel.id}/photos`, {
          method: "POST",
          body: fd,
        });
        if (!res.ok) {
          const err = await res.json();
          alert(err.error || "Ошибка загрузки");
        }
      }
      await loadModels();
      // refresh selected model
      const res = await fetch(`/api/models/${selectedModel.id}`);
      if (res.ok) {
        const row = (await res.json()) as DbModel;
        setSelectedModel(parseModel(row));
      }
    } catch { /* ignore */ }
    setUploading(false);
  };

  const handleDeletePhoto = async (url: string) => {
    if (!selectedModel) return;
    try {
      await fetch(`/api/models/${selectedModel.id}/photos`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      await loadModels();
      setSelectedModel((prev) => prev ? { ...prev, photos: prev.photos.filter((p) => p !== url) } : null);
    } catch { /* ignore */ }
  };

  const handleSetAvatar = async (url: string) => {
    if (!selectedModel) return;
    try {
      await fetch(`/api/models/${selectedModel.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar_url: url }),
      });
      await loadModels();
      setSelectedModel((prev) => prev ? { ...prev, avatar_url: url } : null);
    } catch { /* ignore */ }
  };

  const handleAutofill = async () => {
    if (!selectedModel) return;
    setAutofilling(true);
    try {
      const res = await fetch(`/api/models/${selectedModel.id}/autofill`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = await res.json();
        alert(err.error || "Ошибка автозаполнения");
        setAutofilling(false);
        return;
      }
      const data = await res.json();
      await loadModels();
      if (data.model) {
        setSelectedModel(parseModel(data.model as DbModel));
      }
    } catch { /* ignore */ }
    setAutofilling(false);
  };

  const handleDescribePhotos = async () => {
    if (!selectedModel) return;
    setDescribing(true);
    try {
      const res = await fetch(`/api/models/${selectedModel.id}/describe-photos`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = await res.json();
        alert(err.error || "Ошибка описания фото");
        setDescribing(false);
        return;
      }
      const data = await res.json();
      await loadModels();
      if (data.descriptions) {
        setSelectedModel((prev) => prev ? { ...prev, photo_descriptions: data.descriptions } : null);
      }
    } catch { /* ignore */ }
    setDescribing(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files.length > 0) {
      handlePhotoUpload(e.dataTransfer.files);
    }
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text)]">Модели</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Управление AI моделями / персонами. Каждая модель — отдельный аккаунт с метриками и стратегией.
          </p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn btn-primary">
          <Plus size={16} /> Новая модель
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="card mb-6">
          <h3 className="mb-4 text-lg font-medium text-[var(--text)]">Создать модель</h3>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="field-label">Имя модели</label>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Например: Model C"
                className="field-control"
              />
            </div>
            <div>
              <label className="field-label">Стиль</label>
              <input
                value={newStyle}
                onChange={(e) => setNewStyle(e.target.value)}
                placeholder="Glamour, ASMR, Dance..."
                className="field-control"
              />
            </div>
          </div>
          <div className="mt-4 flex gap-3">
            <button onClick={createModel} className="btn btn-primary">Создать</button>
            <button onClick={() => setShowCreate(false)} className="btn btn-ghost">Отмена</button>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        {/* Model list */}
        <div className="space-y-3">
          {models.map((model) => (
            <div
              key={model.id}
              onClick={() => setSelectedModel(model)}
              className={`card card-hover cursor-pointer ${
                selectedModel?.id === model.id ? "!border-[var(--accent)]" : ""
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  {model.avatar_url ? (
                    <img src={model.avatar_url} alt={model.name} className="h-12 w-12 rounded-xl object-cover" />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-lg font-semibold text-[var(--accent)]">
                      {model.name.charAt(0)}
                    </div>
                  )}
                  <div>
                    <p className="font-medium text-[var(--text)]">{model.name}</p>
                    <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{model.style}</p>
                    {(model.location || model.timezone) && (
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {model.location && <><MapPin size={10} className="mr-0.5 inline" />{model.location}</>}
                        {model.location && model.timezone && " · "}
                        {model.timezone && <><Clock size={10} className="mr-0.5 inline" />{model.timezone}</>}
                      </p>
                    )}
                    {model.primary_angle && (
                      <p className="mt-1">
                        <span className="badge badge-info text-[10px]"><Tag size={9} className="mr-0.5 inline" />{model.primary_angle}</span>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <ChevronRight size={16} className="text-[var(--text-muted)]" />
                </div>
              </div>
            </div>
          ))}

          {models.length === 0 && loaded && (
            <div className="empty-state">
              <Users size={40} />
              <p>Моделей пока нет. Создайте первую.</p>
            </div>
          )}
        </div>

        {/* Model detail */}
        {selectedModel && (
          <div className="card sticky top-8 max-h-[calc(100vh-120px)] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {selectedModel.avatar_url ? (
                  <img src={selectedModel.avatar_url} alt={selectedModel.name} className="h-10 w-10 rounded-lg object-cover" />
                ) : null}
                <h3 className="text-lg font-semibold text-[var(--text)]">{selectedModel.name}</h3>
              </div>
              <div className="flex gap-2">
                {editMode ? (
                  <>
                    <button onClick={saveEdit} className="btn btn-primary btn-sm"><Save size={14} /> Сохранить</button>
                    <button onClick={() => setEditMode(false)} className="btn btn-ghost btn-sm"><X size={14} /></button>
                  </>
                ) : (
                  <>
                    <button onClick={() => startEdit(selectedModel)} className="btn btn-ghost btn-sm"><Edit2 size={14} /></button>
                    <button
                      onClick={() => deleteModel(selectedModel.id)}
                      className="btn btn-ghost btn-sm text-[var(--danger)]"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Photo Gallery */}
            <div className="mt-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Фотографии ({selectedModel.photos.length})</p>
                <div className="flex gap-2">
                  {selectedModel.photos.length > 0 && (
                    <>
                      <button
                        onClick={handleDescribePhotos}
                        disabled={describing}
                        className="btn btn-ghost btn-sm text-xs"
                        title="Сгенерировать описания фото для агента (пропускает уже описанные)"
                      >
                        {describing ? <Loader2 size={12} className="animate-spin" /> : <ImageIcon size={12} />}
                        {describing ? "Описание..." : `Описать фото${Object.keys(selectedModel.photo_descriptions).length > 0 ? ` (${Object.keys(selectedModel.photo_descriptions).length}/${selectedModel.photos.length})` : ""}`}
                      </button>
                      <button
                        onClick={handleAutofill}
                        disabled={autofilling}
                        className="btn btn-ghost btn-sm text-xs"
                        title="Автозаполнить био из фото через Claude Vision"
                      >
                        {autofilling ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                        {autofilling ? "Анализ..." : "Автозаполнить био"}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Photo grid */}
              {selectedModel.photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2 mb-3">
                  {selectedModel.photos.map((url, i) => (
                    <div key={i} className="group relative">
                      <img src={url} alt={`Photo ${i + 1}`} className="h-24 w-full rounded-lg object-cover" />
                      {selectedModel.photo_descriptions[url] && (
                        <div className="absolute bottom-0 left-0 right-0 rounded-b-lg bg-black/70 px-1.5 py-1 text-[9px] leading-tight text-white/80 line-clamp-2">
                          {selectedModel.photo_descriptions[url]}
                        </div>
                      )}
                      <div className="absolute inset-0 flex items-center justify-center gap-1 rounded-lg bg-black/50 opacity-0 transition group-hover:opacity-100">
                        <button
                          onClick={(e) => { e.stopPropagation(); handleSetAvatar(url); }}
                          className="rounded-full bg-white/20 p-1 text-white hover:bg-white/40"
                          title="Сделать аватаром"
                        >
                          <Globe size={12} />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDeletePhoto(url); }}
                          className="rounded-full bg-white/20 p-1 text-white hover:bg-red-500/80"
                          title="Удалить"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Drop zone */}
              <div
                ref={dropZoneRef}
                onDrop={handleDrop}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onClick={() => fileInputRef.current?.click()}
                className="flex cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-[var(--border)] bg-[var(--bg-input)] p-4 text-sm text-[var(--text-muted)] hover:border-[var(--accent)] transition"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handlePhotoUpload(e.target.files)}
                />
                {uploading ? (
                  <><Loader2 size={16} className="animate-spin mr-2" /> Загрузка...</>
                ) : (
                  <><Upload size={16} className="mr-2" /> Перетащите фото или нажмите</>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-4">
              {editMode ? (
                <>
                  <div>
                    <label className="field-label">Имя</label>
                    <input value={editData.name} onChange={(e) => setEditData((d) => ({ ...d, name: e.target.value }))} className="field-control" />
                  </div>
                  <div>
                    <label className="field-label">Стиль</label>
                    <input value={editData.style} onChange={(e) => setEditData((d) => ({ ...d, style: e.target.value }))} className="field-control" />
                  </div>
                  <div className="grid gap-4 grid-cols-2">
                    <div>
                      <label className="field-label"><MapPin size={12} className="inline mr-1" />Локация</label>
                      <input value={editData.location} onChange={(e) => setEditData((d) => ({ ...d, location: e.target.value }))} className="field-control" placeholder="Москва, Бали..." />
                    </div>
                    <div>
                      <label className="field-label"><Clock size={12} className="inline mr-1" />Timezone</label>
                      <input value={editData.timezone} onChange={(e) => setEditData((d) => ({ ...d, timezone: e.target.value }))} className="field-control" placeholder="Europe/Moscow, Asia/Bali..." />
                    </div>
                  </div>
                  <div>
                    <label className="field-label">Стратегия</label>
                    <textarea value={editData.strategy} onChange={(e) => setEditData((d) => ({ ...d, strategy: e.target.value }))} className="field-control" rows={3} />
                  </div>
                  <div>
                    <label className="field-label">Заметки</label>
                    <textarea value={editData.notes} onChange={(e) => setEditData((d) => ({ ...d, notes: e.target.value }))} className="field-control" rows={3} />
                  </div>

                  <div className="rounded-xl bg-[var(--bg-input)] p-3 space-y-4">
                    <p className="text-xs font-medium uppercase tracking-[0.1em] text-[var(--accent)]">Профиль для агента и промптов</p>
                    <div>
                      <label className="field-label">Внешность (appearance)</label>
                      <textarea value={editData.appearance} onChange={(e) => setEditData((d) => ({ ...d, appearance: e.target.value }))} className="field-control" rows={3} placeholder="Detailed description for video generation..." />
                    </div>
                    <div>
                      <label className="field-label">Этнический тип</label>
                      <input value={editData.ethnicity_look} onChange={(e) => setEditData((d) => ({ ...d, ethnicity_look: e.target.value }))} className="field-control" placeholder="East Asian, Mediterranean..." />
                    </div>
                    <div>
                      <label className="field-label">Отличительные черты</label>
                      <textarea value={editData.distinguishing_features} onChange={(e) => setEditData((d) => ({ ...d, distinguishing_features: e.target.value }))} className="field-control" rows={2} placeholder="Тату, пирсинг, родинки, улыбка..." />
                    </div>
                    <div>
                      <label className="field-label">Стиль одежды</label>
                      <input value={editData.clothing_style} onChange={(e) => setEditData((d) => ({ ...d, clothing_style: e.target.value }))} className="field-control" placeholder="Streetwear, elegant, sporty..." />
                    </div>
                    <div>
                      <label className="field-label">Заметки по качеству фото</label>
                      <textarea value={editData.photo_quality_notes} onChange={(e) => setEditData((d) => ({ ...d, photo_quality_notes: e.target.value }))} className="field-control" rows={2} placeholder="Освещение, углы, фон..." />
                    </div>
                  </div>

                  {/* Angle / Образ */}
                  <div className="rounded-xl bg-[var(--bg-input)] p-3 space-y-4">
                    <p className="text-xs font-medium uppercase tracking-[0.1em] text-[var(--accent)]"><Tag size={12} className="inline mr-1" />Angle / Образ</p>
                    <div>
                      <label className="field-label">Основной angle</label>
                      <input value={editData.primary_angle} onChange={(e) => setEditData((d) => ({ ...d, primary_angle: e.target.value }))} className="field-control" placeholder="college student at NYU, nurse in LA..." />
                    </div>
                    <div>
                      <label className="field-label">Дополнительные angles (через запятую)</label>
                      <input value={editData.secondary_angles} onChange={(e) => setEditData((d) => ({ ...d, secondary_angles: e.target.value }))} className="field-control" placeholder="yoga instructor, foodie, bookworm..." />
                    </div>
                    <div>
                      <label className="field-label">Backstory</label>
                      <textarea value={editData.angle_backstory} onChange={(e) => setEditData((d) => ({ ...d, angle_backstory: e.target.value }))} className="field-control" rows={3} placeholder="22, junior, psychology major, dorm in East Village, obsessed with iced matcha, always late to class..." />
                    </div>
                    <div>
                      <label className="field-label">Props / Реквизит (через запятую)</label>
                      <input value={editData.angle_props} onChange={(e) => setEditData((d) => ({ ...d, angle_props: e.target.value }))} className="field-control" placeholder="textbooks, laptop, iced matcha, oversized hoodie, airpods..." />
                    </div>
                  </div>

                  <div>
                    <label className="field-label">Лучшие форматы</label>
                    <input value={editData.best_formats} onChange={(e) => setEditData((d) => ({ ...d, best_formats: e.target.value }))} className="field-control" placeholder="dark aesthetic, humor, ASMR..." />
                  </div>
                  <div>
                    <label className="field-label">Чего избегать</label>
                    <input value={editData.avoid} onChange={(e) => setEditData((d) => ({ ...d, avoid: e.target.value }))} className="field-control" placeholder="Яркие цвета, fast-motion..." />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <p className="text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Стиль</p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{selectedModel.style || "Не задан"}</p>
                  </div>
                  {(selectedModel.location || selectedModel.timezone) && (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]"><MapPin size={10} className="inline mr-0.5" />Локация</p>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">{selectedModel.location || "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]"><Clock size={10} className="inline mr-0.5" />Timezone</p>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">{selectedModel.timezone || "—"}</p>
                      </div>
                    </div>
                  )}
                  <div>
                    <p className="text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Платформы</p>
                    <div className="mt-1 flex gap-2">
                      {selectedModel.platforms.map((p) => (
                        <span key={p} className="badge badge-info">{p}</span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Стратегия</p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{selectedModel.strategy || "Не задана"}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Заметки</p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{selectedModel.notes || "Нет заметок"}</p>
                  </div>

                  {/* Agent profile section */}
                  <div className="rounded-xl bg-[var(--bg-input)] p-3 space-y-3">
                    <p className="text-xs font-medium uppercase tracking-[0.1em] text-[var(--accent)]">Профиль для агента</p>
                    <div>
                      <p className="text-xs text-[var(--text-muted)]">Внешность</p>
                      <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{selectedModel.appearance || "Не задана"}</p>
                    </div>
                    {selectedModel.ethnicity_look && (
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">Этнический тип</p>
                        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{selectedModel.ethnicity_look}</p>
                      </div>
                    )}
                    {selectedModel.distinguishing_features && (
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">Отличительные черты</p>
                        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{selectedModel.distinguishing_features}</p>
                      </div>
                    )}
                    {selectedModel.clothing_style && (
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">Стиль одежды</p>
                        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{selectedModel.clothing_style}</p>
                      </div>
                    )}
                    {selectedModel.photo_quality_notes && (
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">Заметки по фото</p>
                        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{selectedModel.photo_quality_notes}</p>
                      </div>
                    )}
                  </div>

                  {/* Angle / Образ display */}
                  {(selectedModel.primary_angle || selectedModel.angle_backstory) && (
                    <div className="rounded-xl bg-[var(--bg-input)] p-3 space-y-3">
                      <p className="text-xs font-medium uppercase tracking-[0.1em] text-[var(--accent)]"><Tag size={12} className="inline mr-1" />Angle / Образ</p>
                      {selectedModel.primary_angle && (
                        <div>
                          <p className="text-xs text-[var(--text-muted)]">Основной angle</p>
                          <span className="mt-1 inline-block badge badge-info">{selectedModel.primary_angle}</span>
                        </div>
                      )}
                      {selectedModel.secondary_angles.length > 0 && (
                        <div>
                          <p className="text-xs text-[var(--text-muted)]">Дополн. angles</p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {selectedModel.secondary_angles.map((a) => (
                              <span key={a} className="badge badge-warning">{a}</span>
                            ))}
                          </div>
                        </div>
                      )}
                      {selectedModel.angle_backstory && (
                        <div>
                          <p className="text-xs text-[var(--text-muted)]">Backstory</p>
                          <p className="mt-0.5 text-sm text-[var(--text-secondary)] italic">{selectedModel.angle_backstory}</p>
                        </div>
                      )}
                      {selectedModel.angle_props.length > 0 && (
                        <div>
                          <p className="text-xs text-[var(--text-muted)]">Props</p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {selectedModel.angle_props.map((p) => (
                              <span key={p} className="badge">{p}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <p className="text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Лучшие форматы</p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{selectedModel.best_formats || "Не заданы"}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Чего избегать</p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{selectedModel.avoid || "Не задано"}</p>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Users(props: { size: number }) {
  return (
    <svg width={props.size} height={props.size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}
