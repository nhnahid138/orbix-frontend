"use client";

import { productImageUrl } from "../../../../lib/product-image";
import Link from "next/link";
import { FormEvent,Fragment,useCallback,useEffect,useRef,useState,type ReactNode } from "react";
import { useParams } from "next/navigation";
import { api,errorMessage } from "../../../../lib/api";

import { PricingFields, readPricing, money, type VariantPricing } from "./product-pricing";

function categoryOptions(categories: Row[], excludedId?: number) {
  const byId = new Map(categories.map(category => [category.id, category]));
  const options = categories.flatMap(category => {
    const names: string[] = [];
    const visited = new Set<number>();
    let current: Row | undefined = category;
    while (current?.id !== undefined) {
      if (current.id === excludedId || visited.has(current.id)) return [];
      visited.add(current.id);
      names.unshift(current.name ?? "");
      current = current.parent ? byId.get(current.parent.id) : undefined;
    }
    return [{ id: category.id, label: names.join(" › ") }];
  });
  return options.sort((a, b) => a.label.localeCompare(b.label))
    .map(option => <option key={option.id} value={option.id}>{option.label}</option>);
}

type VariantRow=VariantPricing & {id:number;sku:string;name?:string|null;stockQuantity:number;isActive?:boolean};
type OrderUser={name?:string|null;email?:string|null;phoneNumber?:string|null};
type OrderItemRow={id?:number;productName?:string;sku?:string;unitPriceMinor?:number;quantity?:number;lineTotalMinor?:number};
type OrderPaymentRow={id?:number;provider?:string;status?:string;amountMinor?:number};
type Row={ [key:string]:unknown; id?:number; orderNumber?:string; name?:string; slug?:string; description?:string; isFeatured?:boolean; seoTitle?:string; seoDescription?:string; category?:{id:number;name:string}|null; status?:string; orderStatus?:string; paymentStatus?:string; createdAt?:string; isActive?:boolean; variants?:VariantRow[]; images?:{url:string;alt?:string|null;sortOrder?:number}[]; parent?: {id:number; name:string} | null; user?:OrderUser|null; guestName?:string|null; guestPhone?:string|null; shippingAddress?:Record<string,unknown>|null; items?:OrderItemRow[]; payments?:OrderPaymentRow[]; subtotalMinor?:number; discountMinor?:number; shippingMinor?:number; totalMinor?:number; currency?:string; };
function CreateProductPhotoFields({ busy }: { busy: boolean }) {
  const [fields, setFields] = useState([0]);
  const nextField = useRef(1);

  function addPhotoField() {
    const id = nextField.current++;
    setFields((current) => [...current, id]);
  }

  return (
    <fieldset className="admin-create-photos span-two" disabled={busy}>
      <legend>Product photos</legend>
      <small>The first selected photo will appear on product cards.</small>
      {fields.map((id, index) => (
        <div className="admin-create-photo-row" key={id}>
          <label>
            Photo {index + 1}
            <input name="imageFile" type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" />
          </label>
          {fields.length > 1 && (
            <button type="button" className="text-button" aria-label={`Remove photo field ${index + 1}`}
              onClick={() => setFields((current) => current.filter((field) => field !== id))}>
              Remove
            </button>
          )}
        </div>
      ))}
      <button type="button" className="text-button" onClick={addPhotoField}>＋ Add more photo</button>
      <label>Add an image URL<input name="imageUrl" type="url" placeholder="https://…"/></label>
    </fieldset>
  );
}

async function uploadProductImages(form: FormData, name: string) {
  const images: { url: string; alt: string }[] = [];
  for (const entry of form.getAll("imageFile")) {
    if (!(entry instanceof File) || !entry.size) continue;
    const body = new FormData();
    body.append("file", entry);
    const { url } = await api<{ url: string }>("/admin/media/products", { method: "POST", body });
    images.push({ url, alt: name });
  }
  const linkedImage = String(form.get("imageUrl") ?? "").trim();
  if (linkedImage) images.push({ url: linkedImage, alt: name });
  return images;
}

const config:Record<string,{title:string;eyebrow:string;endpoint:string;columns:string[]}>={products:{title:"Products & stock",eyebrow:"CATALOG",endpoint:"/admin/products?limit=100",columns:["name","status","category","variants"]},categories:{title:"Categories",eyebrow:"CATALOG",endpoint:"/admin/categories",columns:["name","mainImageUrl","coverImageUrl","parent","slug","isActive","sortOrder"]},orders:{title:"Orders",eyebrow:"FULFILMENT",endpoint:"/admin/orders?limit=100",columns:["orderNumber","orderStatus","paymentStatus","totalMinor","createdAt"]},coupons:{title:"Coupons",eyebrow:"PROMOTIONS",endpoint:"/admin/coupons",columns:["code","discountType","discountValue","usageCount","isActive"]},reviews:{title:"Customer reviews",eyebrow:"COMMUNITY",endpoint:"/admin/reviews",columns:["product","user","rating","body","status"]},users:{title:"Customers",eyebrow:"PEOPLE",endpoint:"/admin/users?limit=100",columns:["name","email","phoneNumber","status","createdAt"]},"audit-logs":{title:"Store audit trail",eyebrow:"ACCOUNTABILITY",endpoint:"/admin/audit-logs?limit=100",columns:["action","entityType","entityId","actor","createdAt"]}};
function isGuestOrder(row:Row){return row.user===null||Boolean(row.guestPhone||row.guestName)}
function guestContact(row:Row){const address=(row.shippingAddress??{}) as Record<string,unknown>;const name=typeof row.guestName==="string"&&row.guestName?row.guestName:typeof address.recipient==="string"?address.recipient:"";const phone=typeof row.guestPhone==="string"&&row.guestPhone?row.guestPhone:typeof address.phone==="string"?address.phone:"";return [name,phone].filter(Boolean).join(" · ")}
function show(value:unknown,key:string){if(value===null||value===undefined)return "—";if(typeof value==="boolean")return value?"Active":"Hidden";if(typeof value==="object"){if(Array.isArray(value))return `${value.length} items`;if("name"in value)return String(value.name);if("email"in value)return String(value.email);if("slug"in value)return String(value.slug);return JSON.stringify(value)}if(typeof value==="number"&&key.toLowerCase().includes("minor"))return `৳${Math.round(value/100).toLocaleString("en-BD")}`;if(typeof value==="string"&&(key.toLowerCase().includes("date")||key==="createdAt"))return new Date(value).toLocaleDateString("en-BD");return String(value)}
function humanizeKey(key:string){return key.replace(/([A-Z])/g," $1").replace(/_/g," ").replace(/^./,(letter)=>letter.toUpperCase())}
const addressLabels:Record<string,string>={recipient:"Recipient",fullName:"Full name",name:"Name",phone:"Phone",line1:"Address line 1",line2:"Address line 2",address:"Address",area:"Area",district:"District",city:"City",region:"District / region",postalCode:"Postal code",country:"Country",note:"Delivery note",notes:"Delivery note"};
const addressOrder=["recipient","fullName","name","phone","line1","line2","address","area","district","city","region","postalCode","country","note","notes"];
function DetailSection({title,children}:{title:string;children:ReactNode}){return <section><h3 style={{margin:"0 0 10px",fontSize:12,letterSpacing:".1em",opacity:.65}}>{title}</h3>{children}</section>}
function DetailField({label,value}:{label:string;value:string}){return <div style={{marginBottom:7}}><small style={{display:"block",fontSize:11,letterSpacing:".06em",textTransform:"uppercase",opacity:.6}}>{label}</small><span>{value}</span></div>}
function OrderDetails({row}:{row:Row}){
  const user=row.user??null;
  const address=(row.shippingAddress??{}) as Record<string,unknown>;
  const addressKeys=Object.keys(address).filter((key)=>{const value=address[key];return value!==null&&value!==undefined&&String(value).trim()!==""});
  addressKeys.sort((a,b)=>{const first=addressOrder.indexOf(a);const second=addressOrder.indexOf(b);return (first<0?addressOrder.length:first)-(second<0?addressOrder.length:second)});
  const items=row.items??[];
  const payments=row.payments??[];
  const placedAt=typeof row.createdAt==="string"?new Date(row.createdAt).toLocaleString("en-BD",{dateStyle:"medium",timeStyle:"short"}):"—";
  const summaryRow=(label:string,value:number,strong=false)=><div style={{display:"flex",justifyContent:"space-between",gap:12,padding:"3px 0",fontWeight:strong?700:400}}><span>{label}</span><span>{money(value)}</span></div>;
  return <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:20,padding:"10px 6px",textAlign:"left"}}>
    <DetailSection title="CUSTOMER">
      {user?<>
        <DetailField label="Type" value="Registered account"/>
        <DetailField label="Name" value={user.name??"—"}/>
        <DetailField label="Email" value={user.email??"—"}/>
        <DetailField label="Phone" value={user.phoneNumber??"—"}/>
      </>:<>
        <DetailField label="Type" value="Guest checkout"/>
        <DetailField label="Name" value={row.guestName??(typeof address.recipient==="string"?address.recipient:"—")}/>
        <DetailField label="Phone" value={row.guestPhone??(typeof address.phone==="string"?address.phone:"—")}/>
      </>}
    </DetailSection>
    <DetailSection title="DELIVERY ADDRESS">
      {addressKeys.length?addressKeys.map((key)=><DetailField key={key} label={addressLabels[key]??humanizeKey(key)} value={String(address[key])}/>):<p style={{margin:0}}>No delivery address recorded.</p>}
    </DetailSection>
    <DetailSection title="PAYMENT & ORDER">
      <DetailField label="Order number" value={row.orderNumber??"—"}/>
      <DetailField label="Order status" value={row.orderStatus?row.orderStatus.replaceAll("_"," "):"—"}/>
      <DetailField label="Payment status" value={row.paymentStatus?row.paymentStatus.replaceAll("_"," "):"—"}/>
      <DetailField label="Placed at" value={placedAt}/>
      {payments.map((payment,index)=><DetailField key={payment.id??index} label={`Payment ${index+1}`} value={`${payment.provider==="cod"?"Cash on delivery":payment.provider??"—"} · ${payment.status?payment.status.replaceAll("_"," "):"—"}${typeof payment.amountMinor==="number"?` · ${money(payment.amountMinor)}`:""}`}/>)}
    </DetailSection>
    <section style={{gridColumn:"1 / -1"}}>
      <h3 style={{margin:"0 0 10px",fontSize:12,letterSpacing:".1em",opacity:.65}}>PRODUCTS ORDERED</h3>
      {items.length?items.map((item,index)=><div key={item.id??index} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"6px 0",borderBottom:"1px solid rgba(127,127,127,.25)"}}><span><b>{item.productName??"—"}</b><br/><small>SKU {item.sku??"—"} · {money(item.unitPriceMinor??0)} × {item.quantity??0}</small></span><b>{money(item.lineTotalMinor??0)}</b></div>):<p style={{margin:0}}>No items recorded for this order.</p>}
      <div style={{maxWidth:340,marginLeft:"auto",marginTop:10}}>
        {summaryRow("Subtotal",row.subtotalMinor??0)}
        {summaryRow("Discount",row.discountMinor??0)}
        {summaryRow("Delivery",row.shippingMinor??0)}
        {summaryRow(`Total${row.currency?` (${row.currency})`:""}`,row.totalMinor??0,true)}
      </div>
    </section>
  </div>;
}
type EditVariant={sku:string;name:string;regular:string;offer:string;cost:string;stockQuantity:number;isActive:boolean};
type EditImage={url:string;alt:string};
function ProductEditForm({product,categories,busy,onSave,onCancel,onError}:{product:Row;categories:Row[];busy:boolean;onSave:(payload:Record<string,unknown>)=>Promise<boolean>;onCancel:()=>void;onError:(message:string)=>void}){
  const [name,setName]=useState(product.name??"");
  const [slug,setSlug]=useState(product.slug??"");
  const [description,setDescription]=useState(product.description??"");
  const [status,setStatus]=useState(product.status??"active");
  const [categoryId,setCategoryId]=useState(product.category?.id?String(product.category.id):"");
  const [isFeatured,setIsFeatured]=useState(Boolean(product.isFeatured));
  const [seoTitle,setSeoTitle]=useState(product.seoTitle??"");
  const [seoDescription,setSeoDescription]=useState(product.seoDescription??"");
  const [variants,setVariants]=useState<EditVariant[]>(()=>(product.variants??[]).map((variant)=>({sku:variant.sku,name:variant.name??"",regular:String((variant.compareAtMinor??variant.priceMinor)/100),offer:variant.compareAtMinor==null?"":String(variant.priceMinor/100),cost:variant.costMinor==null?"":String(variant.costMinor/100),stockQuantity:variant.stockQuantity,isActive:variant.isActive??true})));
  const [images,setImages]=useState<EditImage[]>(()=>[...(product.images??[])].sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0)).map((image)=>({url:image.url,alt:image.alt??""})));
  const [newImageUrl,setNewImageUrl]=useState("");
  function updateVariant(index:number,patch:Partial<EditVariant>){setVariants((current)=>current.map((variant,i)=>i===index?{...variant,...patch}:variant))}
  function minor(value:string){return value.trim()===""?null:Math.round(Number(value)*100)}
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    try{
      const trimmedName=name.trim();
      if(!trimmedName) throw new Error("Product name is required.");
      const uploaded=await uploadProductImages(new FormData(event.currentTarget),trimmedName);
      const allImages=[...images,...uploaded.map((photo)=>({url:photo.url,alt:photo.alt}))];
      if(newImageUrl.trim()) allImages.push({url:newImageUrl.trim(),alt:trimmedName});
      const variantPayload=variants.map((variant)=>{
        const regular=minor(variant.regular);
        const offer=minor(variant.offer);
        if(regular===null) throw new Error(`Regular price is required for ${variant.sku}.`);
        if(offer!==null&&offer>=regular) throw new Error("Offer price must be lower than the regular price.");
        return {sku:variant.sku,name:variant.name.trim()||undefined,priceMinor:offer??regular,compareAtMinor:offer===null?null:regular,costMinor:minor(variant.cost),stockQuantity:variant.stockQuantity,isActive:variant.isActive};
      });
      await onSave({name:trimmedName,slug:slug.trim()||undefined,description,status,isFeatured,seoTitle,seoDescription,categoryId:categoryId?Number(categoryId):undefined,variants:variantPayload,images:allImages.map((image,sortOrder)=>({url:image.url,alt:image.alt||trimmedName,sortOrder}))});
    }catch(reason){onError(errorMessage(reason))}
  }
  const amount={type:"number",min:0,max:20000000,step:"0.01"} as const;
  return <form className="admin-create-form" onSubmit={submit}>
    <h2 className="span-two">Edit product · {product.name}</h2>
    <label>Product name<input value={name} onChange={(e)=>setName(e.target.value)} required minLength={1} maxLength={180}/></label>
    <label>URL slug<input value={slug} onChange={(e)=>setSlug(e.target.value)} maxLength={200}/></label>
    <label>Status<select value={status} onChange={(e)=>setStatus(e.target.value)}><option value="draft">Draft</option><option value="active">Active</option><option value="archived">Archived</option></select></label>
    <label>Category / subcategory<select value={categoryId} onChange={(e)=>setCategoryId(e.target.value)}><option value="">Uncategorized</option>{categoryOptions(categories)}</select></label>
    <label>Feature on homepage<input type="checkbox" checked={isFeatured} onChange={(e)=>setIsFeatured(e.target.checked)}/></label>
    <label className="span-two">Description<textarea value={description} onChange={(e)=>setDescription(e.target.value)} rows={4}/></label>
    {variants.map((variant,index)=><fieldset key={variant.sku} className="span-two" style={{display:"grid",gap:10,border:"1px solid rgba(127,127,127,.35)",borderRadius:12,padding:12}}>
      <legend>Variant · {variant.sku}</legend>
      <label>Variant name<input value={variant.name} onChange={(e)=>updateVariant(index,{name:e.target.value})} maxLength={140}/></label>
      <label>Regular price (BDT)<input {...amount} required value={variant.regular} onChange={(e)=>updateVariant(index,{regular:e.target.value})}/></label>
      <label>Offer price (optional)<input {...amount} value={variant.offer} onChange={(e)=>updateVariant(index,{offer:e.target.value})}/></label>
      <label>Purchase cost per unit (BDT)<input {...amount} value={variant.cost} onChange={(e)=>updateVariant(index,{cost:e.target.value})}/></label>
      <p style={{margin:0}}>In stock: {variant.stockQuantity} — stock changes go through “Adjust stock” so they are recorded in the inventory ledger.</p>
      <label>Variant active<input type="checkbox" checked={variant.isActive} onChange={(e)=>updateVariant(index,{isActive:e.target.checked})}/></label>
    </fieldset>)}
    <fieldset className="admin-create-photos span-two" disabled={busy}>
      <legend>Product photos</legend>
      {images.map((image,index)=><div key={index} style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",marginBottom:8}}>
        <img src={productImageUrl(image.url)} alt={image.alt||`Photo ${index+1}`} style={{width:56,height:56,objectFit:"cover",borderRadius:8}}/>
        <label style={{flex:"1 1 260px"}}>Image URL<input type="url" value={image.url} onChange={(e)=>setImages((current)=>current.map((item,i)=>i===index?{...item,url:e.target.value}:item))}/></label>
        <label style={{flex:"1 1 160px"}}>Alt text<input value={image.alt} onChange={(e)=>setImages((current)=>current.map((item,i)=>i===index?{...item,alt:e.target.value}:item))} maxLength={180}/></label>
        <button type="button" className="text-button" onClick={()=>setImages((current)=>current.filter((_,i)=>i!==index))}>Remove</button>
      </div>)}
      <label>Upload new photos<input name="imageFile" type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif"/></label>
      <label>Add an image URL<input type="url" value={newImageUrl} onChange={(e)=>setNewImageUrl(e.target.value)} placeholder="https://…"/></label>
    </fieldset>
    <label>SEO title<input value={seoTitle} onChange={(e)=>setSeoTitle(e.target.value)} maxLength={180}/></label>
    <label>SEO description<input value={seoDescription} onChange={(e)=>setSeoDescription(e.target.value)} maxLength={320}/></label>
    <div className="span-two" style={{display:"flex",gap:10}}>
      <button disabled={busy} className="admin-primary">{busy?"Saving…":"Save changes"}</button>
      <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}
export default function AdminSectionPage(){const{section}=useParams<{section:string}>();const details=config[section];const[rows,setRows]=useState<Row[]>([]);const[categories,setCategories]=useState<Row[]>([]);const[loading,setLoading]=useState(true);const[error,setError]=useState("");const[notice,setNotice]=useState("");const[search,setSearch]=useState("");const[showForm,setShowForm]=useState(false);const[busy,setBusy]=useState(false);const[stockTarget,setStockTarget]=useState<Row|null>(null);
const [editingProduct, setEditingProduct] = useState<Row | null>(null);
const [editingCategory, setEditingCategory] = useState<Row | null>(null);
const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
const orderKey = (row: Row) => String(row.id ?? row.orderNumber ?? "");

function editCategory(row: Row) {
  setEditingCategory(row);
  setShowForm(true);
  setError("");
  setNotice("");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function deleteCategory(row: Row) {
  if (!window.confirm(`Permanently delete “${row.name}”? Its products will become uncategorized and its subcategories will become top-level categories.`)) return;
  setBusy(true);
  setError("");
  setNotice("");
  try {
    await api(`/admin/categories/${row.id}/permanent`, { method: "DELETE" });
    setRows((current) => current.filter((entry) => entry.id !== row.id));
    if (editingCategory?.id === row.id) {
      setEditingCategory(null);
      setShowForm(false);
    }
    setNotice(`Deleted “${row.name}”.`);
  } catch (reason) {
    setError(errorMessage(reason));
  } finally {
    setBusy(false);
  }
}

const load=useCallback(()=>{if(!details)return;return api<Row[]|{items:Row[]}>(details.endpoint).then((data)=>setRows(Array.isArray(data)?data:(data as {items:Row[]}).items??[])).catch((e)=>setError(errorMessage(e))).finally(()=>setLoading(false))},[details]);useEffect(()=>{load();if(section==="products")api<Row[]>("/admin/categories").then(setCategories).catch(()=>{})},[load,section]);
async function action(row:Row,actionName:string,value?:string){setBusy(true);setError("");setNotice("");try{if(section==="orders")await api(`/admin/orders/${row.id}/status`,{method:"PATCH",body:JSON.stringify({status:value})});else if(section==="reviews")await api(`/admin/reviews/${row.id}`,{method:"PATCH",body:JSON.stringify({status:value})});else if(section==="users")await api(`/admin/users/${row.id}/status`,{method:"PATCH",body:JSON.stringify({status:value})});else if(section==="categories"&&actionName==="archive")await api(`/admin/categories/${row.id}`,{method:"DELETE"});else if(section==="coupons"&&actionName==="archive")await api(`/admin/coupons/${row.id}/archive`,{method:"POST"});else if(section==="products"&&actionName==="feature")await api(`/admin/products/${row.id}`,{method:"PATCH",body:JSON.stringify({isFeatured:!row.isFeatured})});else if(section==="products"&&actionName==="archive")await api(`/admin/products/${row.id}`,{method:"PATCH",body:JSON.stringify({status:"archived"})});setNotice("Changes saved and recorded.");await load()}catch(e){setError(errorMessage(e))}finally{setBusy(false)}}
async function saveProductEdit(payload:Record<string,unknown>):Promise<boolean>{if(!editingProduct)return false;setBusy(true);setError("");try{await api(`/admin/products/${editingProduct.id}`,{method:"PATCH",body:JSON.stringify(payload)});setEditingProduct(null);setNotice("Product updated.");await load();return true}catch(e){setError(errorMessage(e));return false}finally{setBusy(false)}}
async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError("");const form=new FormData(event.currentTarget);try{if(section==="products"){const name=String(form.get("name"));const pricing=readPricing(form);const stock=Number(form.get("stock"));const category=Number(form.get("category"));const photos = await uploadProductImages(form, name);await api("/admin/products",{method:"POST",body:JSON.stringify({name,categoryId:category||undefined,status:"active",isFeatured:form.get("featured")==="on",description:form.get("description"),variants:[{sku:String(form.get("sku")||`${Date.now()}`),...pricing,stockQuantity:stock}],images:photos.map((photo,sortOrder)=>({...photo,sortOrder}))})});}else if(section==="categories"){
  const id = editingCategory?.id;
  const saved = await api<Row>(id ? `/admin/categories/${id}` : "/admin/categories", {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify({
      name: String(form.get("name")).trim(),
      coverImageUrl: await (async () => {
        const file = form.get("coverImage") as File;
        if (!file || file.size === 0) return editingCategory?.coverImageUrl ?? null;
        const data = new FormData(); data.append("file", file);
        return (await api<{url:string}>("/admin/media/categories", {method:"POST", body:data})).url;
      })(),
      mainImageUrl: await (async () => {
        const file = form.get("mainImage") as File;
        if (!file || file.size === 0) return editingCategory?.mainImageUrl ?? null;
        const data = new FormData(); data.append("file", file);
        return (await api<{url:string}>("/admin/media/categories", {method:"POST", body:data})).url;
      })(),
      slug: String(form.get("slug")).trim() || undefined,
      description: String(form.get("description")).trim(),
      parentId: Number(form.get("parentId")) || null,
      sortOrder: Number(form.get("sortOrder") || 0),
      isActive: form.get("isActive") === "on",
    }),
  });
  setRows((current) => id ? current.map((row) => row.id === id ? saved : row) : [...current, saved]);
  setEditingCategory(null);
}else if(section==="coupons"){await api("/admin/coupons",{method:"POST",body:JSON.stringify({code:form.get("code"),discountType:form.get("discountType"),discountValue:Number(form.get("discountValue")),minimumSubtotalMinor:Math.round(Number(form.get("minimumSubtotal")||0)*100),usageLimit:form.get("usageLimit")?Number(form.get("usageLimit")):undefined,isActive:true})});}setShowForm(false);setNotice("Saved successfully.");await load()}catch(e){setError(errorMessage(e))}finally{setBusy(false)}}
async function submitStock(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!stockTarget)return;setBusy(true);const form=new FormData(event.currentTarget);try{await api(`/admin/products/${stockTarget.id}/stock-adjustments`,{method:"POST",body:JSON.stringify({variantId:Number(form.get("variantId")),quantityDelta:Number(form.get("quantityDelta")),reason:form.get("reason"),note:form.get("note")||undefined})});setNotice("Stock adjustment saved to the inventory ledger.");setStockTarget(null);load()}catch(e){setError(errorMessage(e))}finally{setBusy(false)}}
if(!details)return <div className="admin-page"><h1>Section not found</h1><Link href="/admin">Back to overview</Link></div>;
const filtered=rows.filter((row)=>JSON.stringify(row).toLowerCase().includes(search.toLowerCase()));
return <div className="admin-page"><div className="admin-page-heading"><div><small>{details.eyebrow}</small><h1>{details.title}</h1><p>Manage this part of the Orbix store.</p></div>{["products","categories","coupons"].includes(section)&&<button className="admin-primary" disabled={busy} onClick={()=>{setEditingCategory(null);setShowForm((value)=>!value);setNotice("");setError("")}}>{showForm?"Close":"＋ Create new"}</button>}</div>{error&&<div className="inline-error">{error}</div>}{notice&&<div className="inline-success">{notice}</div>}{showForm&&<form key={editingCategory?.id ?? "create"} className="admin-create-form" onSubmit={submit}><h2>{section==="products"?"Add a product":section==="categories"?(editingCategory?"Edit category":"Create category"):"Create a coupon"}</h2>{section==="products"?<><label>Product name<input name="name" required minLength={1}/></label><label>SKU<input name="sku" required/></label><PricingFields/><label>Feature on homepage<input name="featured" type="checkbox"/></label><label>Opening stock<input name="stock" type="number" min="0" required/></label><label>Category / subcategory<select name="category"><option value="">Uncategorized</option>{categoryOptions(categories)}</select></label><CreateProductPhotoFields busy={busy}/><label className="span-two">Description<textarea name="description" rows={3}/></label></>:section==="categories"?<>
  <label>Parent category<select name="parentId" defaultValue={editingCategory?.parent?.id ?? ""}><option value="">None (top-level category)</option>{categoryOptions(rows, editingCategory?.id)}</select></label>
  <label>Category name<input name="name" defaultValue={editingCategory?.name ?? ""} required maxLength={100} pattern=".*\S.*"/></label>
  <label>URL slug<input name="slug" defaultValue={String(editingCategory?.slug ?? "")} maxLength={120}/></label>
  <label className="span-two">Main photo (home page category)<input name="mainImage" type="file" accept="image/jpeg,image/png,image/webp,image/avif"/></label>
  {editingCategory?.mainImageUrl && <img src={String(editingCategory.mainImageUrl)} alt="Current category main photo" style={{maxWidth:180,borderRadius:12}}/>}
  <label className="span-two">Cover photo (category page banner)<input name="coverImage" type="file" accept="image/jpeg,image/png,image/webp,image/avif"/></label>
  {editingCategory?.coverImageUrl && <img src={String(editingCategory.coverImageUrl)} alt="Current category cover" style={{maxWidth:320,borderRadius:12}}/>}
  <label>Sort order<input name="sortOrder" type="number" step="1" defaultValue={Number(editingCategory?.sortOrder ?? 0)}/></label>
  <label className="span-two">Description<textarea name="description" rows={2} maxLength={3000} defaultValue={String(editingCategory?.description ?? "")}/></label>
  <label>Show on storefront<input type="checkbox" name="isActive" defaultChecked={editingCategory?.isActive ?? true}/></label>
</>:<><label>Coupon code<input name="code" required/></label><label>Discount type<select name="discountType"><option value="fixed">Fixed amount</option><option value="percent">Percent</option></select></label><label>Discount value<input name="discountValue" type="number" min="1" required/></label><label>Minimum subtotal (BDT)<input name="minimumSubtotal" type="number" min="0" defaultValue="0"/></label><label>Usage limit<input name="usageLimit" type="number" min="1"/></label></>}<button disabled={busy} className="admin-primary">{busy?"Saving…":"Save"}</button></form>}{stockTarget&&<form className="admin-create-form" onSubmit={submitStock}><h2>Adjust inventory · {String(stockTarget.name??"")}</h2><label>Variant<select name="variantId" required>{(stockTarget.variants??[]).map((variant)=><option key={variant.id} value={variant.id}>{variant.name||variant.sku} · {variant.stockQuantity} in stock</option>)}</select></label><label>Quantity change<input name="quantityDelta" type="number" required/></label><label>Reason<input name="reason" minLength={3} maxLength={40} required placeholder="restock, damage, correction"/></label><label className="span-two">Note<input name="note" maxLength={240}/></label><button disabled={busy} className="admin-primary">{busy?"Saving…":"Record adjustment"}</button><button type="button" className="text-button" onClick={()=>setStockTarget(null)}>Cancel</button></form>}<div className="admin-table-tools"><label>⌕ <input value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="Search this list"/></label><span>{filtered.length} records</span></div><div className="admin-table-wrap">{loading?<div className="admin-loading">Loading store data…</div>:<table className="admin-table"><thead><tr>{details.columns.map((column)=><th key={column}>{column.replace(/[A-Z]/g,(letter)=>` ${letter}`).toUpperCase()}</th>)}<th>ACTIONS</th></tr></thead><tbody>{filtered.map((row,index)=><Fragment key={row.id??row.orderNumber??index}><tr>{details.columns.map((column)=><td key={column}>{section==="categories"&&(column==="mainImageUrl"||column==="coverImageUrl")?(typeof row[column]==="string"&&row[column]?<img className="admin-list-image" src={String(row[column])} alt={`${row.name} ${column==="mainImageUrl"?"main":"cover"} photo`}/>:"—"):section==="products"&&column==="name"?<span className="admin-product-name">{row.images?.[0]?.url?<img className="admin-list-image" src={productImageUrl(row.images[0].url)} alt={String(row.name??"Product")}/>:<span className="admin-list-image admin-image-empty">No image</span>}{row.name}</span>:column==="orderNumber"?<span><button type="button" className="text-button" aria-expanded={expandedOrder===orderKey(row)} onClick={()=>setExpandedOrder(expandedOrder===orderKey(row)?null:orderKey(row))}>{show(row[column],column)} {expandedOrder===orderKey(row)?"▾":"▸"}</button>{section==="orders"&&isGuestOrder(row)&&<><span className="admin-guest-label">Guest</span>{guestContact(row)&&<small className="admin-guest-contact">{guestContact(row)}</small>}</>}</span>:column==="variants"?row.variants?.map(v=><div key={v.id}>{v.sku} · Gross profit/unit: {v.costMinor == null ? "—" : money(v.priceMinor-v.costMinor)}</div>):show(row[column],column)}</td>)}<td><div className="row-actions">{section==="orders"&&<><button type="button" onClick={()=>setExpandedOrder(expandedOrder===orderKey(row)?null:orderKey(row))}>{expandedOrder===orderKey(row)?"Hide details":"Details"}</button><select aria-label="Update order status" value={row.orderStatus} onChange={(e)=>action(row,"status",e.target.value)}><option value="confirmed">Confirmed</option><option value="processing">Processing</option><option value="shipped">Shipped</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option></select></>}{section==="reviews"&&row.status==="pending"&&<><button onClick={()=>action(row,"status","published")}>Publish</button><button onClick={()=>action(row,"status","rejected")}>Reject</button></>}{section==="users"&&<button onClick={()=>action(row,"status",row.status==="blocked"?"active":"blocked")}>{row.status==="blocked"?"Unblock":"Block"}</button>}{section==="categories"&&<>
  <button disabled={busy} onClick={()=>editCategory(row)}>Edit</button>
  {row.isActive && <button disabled={busy} onClick={()=>action(row,"archive")}>Archive</button>}
  <button disabled={busy} className="remove-link" onClick={()=>deleteCategory(row)}>Delete</button>
</>}{section==="coupons"&&row.isActive&&<button onClick={()=>action(row,"archive")}>Archive</button>}{section==="products"&&<><button disabled={busy} aria-expanded={editingProduct?.id===row.id} onClick={()=>{setEditingProduct(editingProduct?.id===row.id?null:row);setError("");setNotice("")}}>{editingProduct?.id===row.id?"Close edit":"Edit"}</button><button disabled={busy} aria-pressed={Boolean(row.isFeatured)} onClick={()=>action(row,"feature")}>{row.isFeatured?"Remove from featured":"Feature on homepage"}</button><button onClick={()=>setStockTarget(row)}>Adjust stock</button><button onClick={()=>action(row,"archive")}>Archive</button></>}</div></td></tr>{section==="orders"&&expandedOrder===orderKey(row)&&<tr><td colSpan={details.columns.length+1}><OrderDetails row={row}/></td></tr>}{section==="products"&&editingProduct?.id===row.id&&<tr><td colSpan={details.columns.length+1}><ProductEditForm key={row.id} product={row} categories={categories} busy={busy} onSave={saveProductEdit} onCancel={()=>setEditingProduct(null)} onError={setError}/></td></tr>}</Fragment>)}</tbody></table>}{!loading&&!filtered.length&&<div className="admin-empty">Nothing here yet.</div>}</div>{section==="products"&&<div className="admin-note">Every inventory change is sent to the backend stock ledger with an operator supplied reason.</div>}</div>}
