import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { ApiError } from '../../lib/api';
import { parseRupees, rupeesFromMinor } from '../../lib/format';
import { errorMessage } from '../../lib/messages';
import { fileToJpegDataUri } from '../../lib/photo';
import { useCategories, useSaveProduct, useSellerProduct, type ProductWrite } from '../../lib/queries';
import type { ProductStatus } from '../../lib/schemas';
import { Chips, ErrorState, Field, Header, Loading } from '../../ui/kit';

/** Same rules as the app/server (productForm.ts / product-rules.ts). */
const SIZE_GROUPS: Record<string, string[]> = {
  alpha: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  waist: ['28', '30', '32', '34', '36', '38', '40'],
  oneSize: ['Free Size'],
};
const sizesFor = (categoryId: string) =>
  SIZE_GROUPS[categoryId === 'cat_jeans' ? 'waist' : categoryId === 'cat_sarees' ? 'oneSize' : 'alpha']!;
const COLOURS = ['Black', 'White', 'Navy', 'Maroon', 'Olive', 'Mustard', 'Beige', 'Teal'];
const key = (size: string, colour: string) => `${size}|${colour}`;

interface Draft {
  title: string;
  description: string;
  categoryId: string;
  price: string;
  colours: string[];
  sizes: string[];
  stock: Record<string, number>;
  images: string[];
}

export function ProductEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const categories = useCategories();
  const existing = useSellerProduct(id);
  const save = useSaveProduct();
  const [draft, setDraft] = useState<Draft>();
  const [loadedStock, setLoadedStock] = useState<Record<string, number>>();
  const [photoError, setPhotoError] = useState<string>();
  const [status, setStatus] = useState<ProductStatus>('draft');

  // Initialise once from the loaded product (or a blank one).
  useEffect(() => {
    if (draft) return;
    if (id && existing.data) {
      const p = existing.data;
      const stock = Object.fromEntries(p.variants.map(v => [key(v.size, v.colour), v.stock]));
      setLoadedStock(stock);
      setStatus(p.status);
      setDraft({
        title: p.title,
        description: p.description,
        categoryId: p.categoryId,
        price: rupeesFromMinor(p.price.amountMinor),
        colours: [...new Set(p.variants.map(v => v.colour))],
        sizes: [...new Set(p.variants.map(v => v.size))],
        stock,
        images: p.images,
      });
    } else if (!id && categories.data?.[0]) {
      setDraft({ title: '', description: '', categoryId: categories.data[0].id, price: '', colours: ['Black'], sizes: ['M'], stock: {}, images: [] });
    }
  }, [id, existing.data, categories.data, draft]);

  const variants = useMemo(
    () => (draft ? draft.colours.flatMap(colour => draft.sizes.map(size => ({ size, colour, stock: draft.stock[key(size, colour)] ?? 0 }))) : []),
    [draft],
  );

  if (existing.isError) return <main className="screen"><Header title="Product" back /><ErrorState error={existing.error} onRetry={() => void existing.refetch()} /></main>;
  if (!draft) return <main className="screen"><Header title={id ? 'Edit product' : 'New product'} back /><Loading /></main>;

  const priceMinor = parseRupees(draft.price);
  const problems = [
    draft.title.trim().length < 3 ? 'Title: at least 3 characters.' : null,
    priceMinor === null ? 'Price: enter an amount like 1299 or 1299.50.' : null,
    variants.length === 0 ? 'Pick at least one size and colour.' : null,
  ].filter(Boolean);

  const submit = (next: ProductStatus) => {
    if (problems.length || priceMinor === null) return;
    const body: ProductWrite = {
      title: draft.title,
      description: draft.description,
      categoryId: draft.categoryId,
      priceMinor,
      variants,
      images: draft.images,
      status: next,
      ...(loadedStock ? { expectedStock: loadedStock } : {}),
    };
    save.mutate({ id, body }, { onSuccess: () => navigate('/seller/products') });
  };

  const addPhotos = async (files: FileList | null) => {
    setPhotoError(undefined);
    for (const file of Array.from(files ?? []).slice(0, 6 - draft.images.length)) {
      try {
        const uri = await fileToJpegDataUri(file);
        setDraft(d => (d ? { ...d, images: [...d.images, uri] } : d));
      } catch (e) {
        setPhotoError(e instanceof Error ? e.message : 'Could not read that photo.');
      }
    }
  };

  const stockConflict = save.error instanceof ApiError && save.error.code === 'stock_changed';
  const toggle = (list: 'colours' | 'sizes', value: string) =>
    setDraft(d => (d ? { ...d, [list]: d[list].includes(value) ? d[list].filter(v => v !== value) : [...d[list], value] } : d));

  return (
    <main className="screen with-action-bar">
      <Header title={id ? 'Edit product' : 'New product'} back />
      <div className="content narrow stack-lg">
        {stockConflict ? (
          <div className="glass card stack-sm" role="alert">
            <strong>Stock changed</strong>
            <p className="caption">An order came in while you were editing. Reload to see the latest stock.</p>
            <button onClick={() => { setDraft(undefined); save.reset(); void existing.refetch(); }}>Reload</button>
          </div>
        ) : null}

        <section className="glass card stack">
          <p className="label">Photos ({draft.images.length}/6)</p>
          <div className="photos">
            {draft.images.map((src, index) => (
              <figure key={index} className="photo">
                <img src={src} alt={`Photo ${index + 1}`} />
                <button className="glass round small" aria-label={`Remove photo ${index + 1}`} onClick={() => setDraft(d => (d ? { ...d, images: d.images.filter((_, i) => i !== index) } : d))}>✕</button>
              </figure>
            ))}
            {draft.images.length < 6 ? (
              <label className="photo add">
                <input type="file" accept="image/jpeg,image/png" multiple onChange={e => void addPhotos(e.target.files)} />
                <span>+ Add photo</span>
              </label>
            ) : null}
          </div>
          {photoError ? <p className="error">{photoError}</p> : <p className="caption">Publishing needs at least one photo.</p>}
        </section>

        <section className="glass card stack">
          <Field label="Title" value={draft.title} maxLength={120} onChange={e => setDraft({ ...draft, title: e.target.value })} />
          <label className="field">
            <span className="label">Description</span>
            <textarea rows={4} maxLength={2000} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} />
          </label>
          <Field label="Price (₹, incl. GST)" prefix="₹" inputMode="decimal" value={draft.price} onChange={e => setDraft({ ...draft, price: e.target.value })} />
          <div className="stack-sm">
            <p className="label">Category</p>
            <Chips
              label="Category"
              value={draft.categoryId}
              options={(categories.data ?? []).map(c => ({ value: c.id, label: c.name }))}
              onChange={categoryId => setDraft({ ...draft, categoryId, sizes: draft.sizes.filter(s => sizesFor(categoryId).includes(s)) })}
            />
          </div>
        </section>

        <section className="glass card stack">
          <p className="label">Sizes</p>
          <Chips multi label="Sizes" value={draft.sizes} options={sizesFor(draft.categoryId).map(s => ({ value: s, label: s }))} onChange={s => toggle('sizes', s)} />
          <p className="label">Colours</p>
          <Chips multi label="Colours" value={draft.colours} options={COLOURS.map(c => ({ value: c, label: c }))} onChange={c => toggle('colours', c)} />
          {variants.length ? (
            <div className="stock-table" role="table" aria-label="Stock">
              {variants.map(v => (
                <label key={key(v.size, v.colour)} className="stock-row frosted">
                  <span>{v.colour} · {v.size}</span>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={v.stock}
                    aria-label={`Stock for ${v.colour} ${v.size}`}
                    onChange={e => setDraft({ ...draft, stock: { ...draft.stock, [key(v.size, v.colour)]: Math.max(0, Math.min(9999, Math.trunc(Number(e.target.value) || 0))) } })}
                  />
                </label>
              ))}
            </div>
          ) : null}
        </section>
        {status !== 'draft' && id ? <p className="caption">Currently {status === 'active' ? 'live' : status}.</p> : null}
      </div>

      <div className="action-bar">
        <div className="glass action-card">
          {problems.length ? <p className="caption">{problems[0]}</p> : null}
          {save.isError && !stockConflict ? <p className="error" role="alert">{errorMessage(save.error)}</p> : null}
          <div className="row-actions">
            <button disabled={save.isPending || problems.length > 0} onClick={() => submit('draft')}>Save draft</button>
            <button className="primary" disabled={save.isPending || problems.length > 0 || draft.images.length === 0} onClick={() => submit('active')}>
              {save.isPending ? 'Saving…' : 'Publish'}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
