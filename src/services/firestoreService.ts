import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../firebase/client';
import {
  calculateCustomerKhataCollection,
  calculateCustomerKhataSaleUpdate,
  calculateInstallmentCreation,
  calculateInstallmentPaymentUpdate,
  calculateSupplierPaymentUpdate,
  calculateSupplierPurchaseUpdate,
  resolveAndValidatePosPayments,
  roundPKR,
  roundQty,
} from '../utils/calculations';
import { getKarachiDateISO, toJsDate } from '../utils/formatters';
import type {
  AttendanceRecord,
  AuditLog,
  Business,
  CashbookEntry,
  Category,
  Customer,
  CustomerLedgerEntry,
  DailyClosing,
  Employee,
  Expense,
  Installment,
  InstallmentPayment,
  Invoice,
  LoyaltyTransaction,
  Membership,
  Offer,
  Order,
  OrderLineItem,
  OrderPaymentMethod,
  OrderStatus,
  OrderTracking,
  Product,
  ProductCost,
  Purchase,
  Review,
  SalaryPayment,
  Sale,
  SaleItem,
  SalePaymentMethod,
  StockMovement,
  Supplier,
  SupplierLedgerEntry,
  UserProfile,
} from '../types/domain';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function rethrowIfDomainError(error: unknown): void {
  if (error instanceof Error && !('code' in error)) {
    throw error;
  }
}

export async function uploadBusinessImage(
  businessId: string,
  folder: 'products' | 'branding' | 'offers',
  file: File,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files (PNG, JPG, WebP) can be uploaded.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image size must be 5 MB or smaller.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `businesses/${businessId}/${folder}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

// ============================================================================
// BUSINESS & AUTH PROFILE OPERATIONS
// ============================================================================

export async function fetchActiveBusinesses(): Promise<Business[]> {
  try {
    const q = query(collection(db, 'businesses'), where('isActive', '==', true), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Business, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'businesses');
  }
}

export async function fetchBusinessBySlug(slug: string): Promise<Business | null> {
  try {
    const q = query(
      collection(db, 'businesses'),
      where('slug', '==', slug),
      where('isActive', '==', true),
      limit(1),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<Business, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'businesses');
  }
}

export async function fetchUserMemberships(uid: string): Promise<Membership[]> {
  try {
    const q = query(collection(db, 'memberships'), where('userUid', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Membership, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'memberships');
  }
}

export async function fetchBusinessMemberships(businessId: string): Promise<Membership[]> {
  try {
    const q = query(collection(db, 'memberships'), where('businessId', '==', businessId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Membership, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'memberships');
  }
}

export async function upsertUserProfile(profile: {
  uid: string;
  email: string;
  displayName: string;
  defaultBusinessId?: string;
}): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const refDoc = doc(db, 'users', profile.uid);
    const existingSnap = await getDoc(refDoc);
    if (!existingSnap.exists()) {
      const payload: Omit<UserProfile, 'id'> = {
        uid: profile.uid,
        email: profile.email,
        displayName: profile.displayName || profile.email,
        ...(profile.defaultBusinessId ? { defaultBusinessId: profile.defaultBusinessId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(refDoc, payload);
    } else {
      await updateDoc(refDoc, {
        displayName: profile.displayName || profile.email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createBusinessWithOwner(
  businessId: string,
  data: Omit<Business, 'id' | 'createdAt' | 'updatedAt'>,
  ownerEmail: string,
  ownerName: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const bizRef = doc(db, 'businesses', businessId);
    const memId = `${businessId}_${data.ownerUid}`;
    const memRef = doc(db, 'memberships', memId);

    batch.set(bizRef, {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(memRef, {
      businessId,
      userUid: data.ownerUid,
      userEmail: ownerEmail,
      displayName: ownerName,
      role: 'owner',
      allowedModules: data.enabledModules || [],
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${businessId}`);
  }
}

export async function updateBusinessSettings(
  businessId: string,
  updates: Partial<Omit<Business, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `businesses/${businessId}`;
  try {
    await updateDoc(doc(db, 'businesses', businessId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveStaffMembership(params: {
  businessId: string;
  userUid: string;
  userEmail: string;
  displayName: string;
  role: Membership['role'];
  allowedModules: Membership['allowedModules'];
  isActive: boolean;
}): Promise<void> {
  const memId = `${params.businessId}_${params.userUid}`;
  try {
    const refDoc = doc(db, 'memberships', memId);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      await setDoc(refDoc, {
        businessId: params.businessId,
        userUid: params.userUid,
        userEmail: params.userEmail,
        displayName: params.displayName,
        role: params.role,
        allowedModules: params.allowedModules || [],
        isActive: params.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(refDoc, {
        displayName: params.displayName,
        role: params.role,
        allowedModules: params.allowedModules || [],
        isActive: params.isActive,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `memberships/${memId}`);
  }
}

// ============================================================================
// PUBLIC CATALOG & STOREFRONT READS
// ============================================================================

export async function fetchCategories(businessId: string, includeInactive = false): Promise<Category[]> {
  try {
    const constraints = includeInactive
      ? [where('businessId', '==', businessId), limit(100)]
      : [where('businessId', '==', businessId), where('isActive', '==', true), limit(100)];
    const snap = await getDocs(query(collection(db, 'categories'), ...constraints));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function fetchProducts(businessId: string, includeInactive = false): Promise<Product[]> {
  try {
    const constraints = includeInactive
      ? [where('businessId', '==', businessId), limit(250)]
      : [where('businessId', '==', businessId), where('isActive', '==', true), limit(250)];
    const snap = await getDocs(query(collection(db, 'products'), ...constraints));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function fetchProductCosts(businessId: string): Promise<Record<string, ProductCost>> {
  try {
    const snap = await getDocs(
      query(collection(db, 'productCosts'), where('businessId', '==', businessId), limit(250)),
    );
    const map: Record<string, ProductCost> = {};
    snap.docs.forEach((d) => {
      const data = d.data() as Omit<ProductCost, 'id'>;
      map[data.productId] = { id: d.id, ...data };
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'productCosts');
  }
}

export async function fetchOffers(businessId: string, activeOnly = true): Promise<Offer[]> {
  try {
    const constraints = activeOnly
      ? [where('businessId', '==', businessId), where('isActive', '==', true), limit(50)]
      : [where('businessId', '==', businessId), limit(50)];
    const snap = await getDocs(query(collection(db, 'offers'), ...constraints));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Offer, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'offers');
  }
}

export async function fetchReviews(businessId: string): Promise<Review[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'reviews'),
        where('businessId', '==', businessId),
        where('isPublished', '==', true),
        limit(30),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

// ============================================================================
// PUBLIC CHECKOUT & ORDER TRACKING
// ============================================================================

export async function placePublicOrder(params: {
  businessId: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  city: string;
  area?: string;
  notes?: string;
  paymentMethod: OrderPaymentMethod;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
  items: OrderLineItem[];
}): Promise<string> {
  const orderNumber = `SM-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
  const digits = params.customerPhone.replace(/\D/g, '');
  const phoneLast4 = digits.slice(-4).padStart(4, '0');
  const paymentStatus =
    params.paymentMethod === 'bank_transfer' ||
    params.paymentMethod === 'easypaisa' ||
    params.paymentMethod === 'jazzcash'
      ? 'pending_verification'
      : 'unpaid';

  try {
    const batch = writeBatch(db);
    const orderRef = doc(db, 'orders', orderNumber);
    const trackRef = doc(db, 'orderTracking', orderNumber);

    batch.set(orderRef, {
      businessId: params.businessId,
      orderNumber,
      customerName: params.customerName,
      customerPhone: params.customerPhone,
      deliveryAddress: params.deliveryAddress,
      city: params.city,
      area: params.area || '',
      notes: params.notes || '',
      paymentMethod: params.paymentMethod,
      paymentStatus,
      status: 'pending',
      subtotal: params.subtotal,
      discountAmount: params.discountAmount,
      deliveryFee: params.deliveryFee,
      totalAmount: params.totalAmount,
      itemsCount: params.items.reduce((acc, i) => acc + i.quantity, 0),
      items: params.items,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(trackRef, {
      businessId: params.businessId,
      orderNumber,
      phoneLast4,
      status: 'pending',
      paymentMethod: params.paymentMethod,
      paymentStatus,
      totalAmount: params.totalAmount,
      itemsCount: params.items.reduce((acc, i) => acc + i.quantity, 0),
      city: params.city,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return orderNumber;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderNumber}`);
  }
}

export async function lookupOrderTracking(orderNumber: string): Promise<OrderTracking | null> {
  const cleanId = orderNumber.trim();
  if (!cleanId) return null;
  try {
    const snap = await getDoc(doc(db, 'orderTracking', cleanId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<OrderTracking, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `orderTracking/${cleanId}`);
  }
}

// ============================================================================
// ADMIN CRUD: CATEGORIES, PRODUCTS, OFFERS, REVIEWS
// ============================================================================

export async function saveCategory(
  businessId: string,
  data: Omit<Category, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>,
  categoryId?: string,
): Promise<string> {
  const id = categoryId || makeId('cat');
  try {
    if (categoryId) {
      const catRef = doc(db, 'categories', id);
      const snap = await getDoc(catRef);
      if (!snap.exists()) throw new Error('Category not found.');
      if ((snap.data() as Category).businessId !== businessId) {
        throw new Error('Cross-tenant category access blocked.');
      }
      await updateDoc(catRef, {
        ...data,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'categories', id), {
        businessId,
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
  }
}

export async function saveProductWithCost(
  businessId: string,
  productData: Omit<Product, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>,
  purchaseCost: number,
  supplierId: string,
  productId?: string,
): Promise<string> {
  const id = productId || makeId('prod');
  const actorUid = auth.currentUser?.uid || 'system';
  const actorEmail = auth.currentUser?.email || 'unknown';
  try {
    const prodRef = doc(db, 'products', id);
    const costRef = doc(db, 'productCosts', id);

    if (productId) {
      const existingSnap = await getDoc(prodRef);
      if (!existingSnap.exists()) throw new Error('Product not found.');
      if ((existingSnap.data() as Product).businessId !== businessId) {
        throw new Error('Cross-tenant product access blocked.');
      }
    }

    const batch = writeBatch(db);
    if (productId) {
      batch.update(prodRef, {
        ...productData,
        updatedAt: serverTimestamp(),
      });
      batch.set(
        costRef,
        {
          businessId,
          productId: id,
          purchaseCost: roundPKR(purchaseCost),
          ...(supplierId ? { supplierId } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } else {
      batch.set(prodRef, {
        businessId,
        ...productData,
        popularityScore: productData.popularityScore ?? 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(costRef, {
        businessId,
        productId: id,
        purchaseCost: roundPKR(purchaseCost),
        ...(supplierId ? { supplierId } : {}),
        updatedAt: serverTimestamp(),
      });
      if (productData.stockQty > 0) {
        const moveRef = doc(db, 'stockMovements', makeId('stk'));
        batch.set(moveRef, {
          businessId,
          productId: id,
          productName: productData.name,
          type: 'received',
          quantityDelta: roundQty(productData.stockQty),
          previousQty: 0,
          newQty: roundQty(productData.stockQty),
          reason: 'Initial opening stock',
          referenceId: id,
          actorUid,
          createdAt: serverTimestamp(),
        });
      }
    }

    const logRef = doc(db, 'auditLogs', makeId('log'));
    batch.set(logRef, {
      businessId,
      actorUid,
      actorEmail,
      action: productId ? 'product_updated' : 'product_created',
      entityType: 'product',
      entityId: id,
      summary: `${productId ? 'Updated' : 'Created'} product ${productData.name} (${productData.sku})`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return id;
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
  }
}

export async function toggleProductActive(
  businessId: string,
  productId: string,
  isActive: boolean,
): Promise<void> {
  try {
    const prodRef = doc(db, 'products', productId);
    const snap = await getDoc(prodRef);
    if (!snap.exists()) throw new Error('Product not found.');
    if ((snap.data() as Product).businessId !== businessId) {
      throw new Error('Cross-tenant product access blocked.');
    }
    await updateDoc(prodRef, { isActive, updatedAt: serverTimestamp() });
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function recordStockAdjustment(params: {
  businessId: string;
  productId: string;
  type: StockMovement['type'];
  quantityDelta: number;
  reason: string;
}): Promise<void> {
  const actorUid = auth.currentUser?.uid || '';
  const actorEmail = auth.currentUser?.email || '';
  if (!actorUid) throw new Error('Authentication required');
  const delta = roundQty(params.quantityDelta);
  if (!Number.isFinite(delta) || delta === 0) {
    throw new Error('Stock movement quantity must be non-zero.');
  }
  if ((params.type === 'received' || params.type === 'returned') && delta < 0) {
    throw new Error(`Stock movement "${params.type}" must have a positive quantity.`);
  }
  if ((params.type === 'damaged' || params.type === 'sold') && delta > 0) {
    throw new Error(`Stock movement "${params.type}" must reduce stock.`);
  }

  try {
    await runTransaction(db, async (tx) => {
      const prodRef = doc(db, 'products', params.productId);
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) throw new Error('Product not found');
      const prod = prodSnap.data() as Omit<Product, 'id'>;
      if (prod.businessId !== params.businessId) {
        throw new Error('Cross-tenant product access blocked.');
      }
      const previousQty = roundQty(prod.stockQty);
      const newQty = roundQty(previousQty + delta);
      if (newQty < 0) {
        throw new Error(`Insufficient stock. Available: ${previousQty} ${prod.unit}`);
      }

      tx.update(prodRef, {
        stockQty: newQty,
        updatedAt: serverTimestamp(),
      });

      const moveId = makeId('stk');
      tx.set(doc(db, 'stockMovements', moveId), {
        businessId: params.businessId,
        productId: params.productId,
        productName: prod.name,
        type: params.type,
        quantityDelta: delta,
        previousQty,
        newQty,
        reason: params.reason.trim(),
        actorUid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auditLogs', makeId('log')), {
        businessId: params.businessId,
        actorUid,
        actorEmail,
        action: `stock_${params.type}`,
        entityType: 'product',
        entityId: params.productId,
        summary: `Stock ${params.type}: ${prod.name} (${previousQty} -> ${newQty}) — ${params.reason.trim()}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.UPDATE, `products/${params.productId}`);
  }
}

// ============================================================================
// ATOMIC POS SALE, REVERSAL & ORDER CONVERSION
// ============================================================================

export async function completePosSale(params: {
  businessId: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  items: { productId: string; quantity: number; unitPrice: number }[];
  discountAmount: number;
  taxAmount: number;
  paidCash: number;
  paidBank: number;
  paidWallet: number;
  walletChannel?: 'easypaisa' | 'jazzcash';
  creditAmount: number;
  paymentMethod: SalePaymentMethod;
  cashTendered?: number;
  changeReturned?: number;
  loyaltySpendUnit?: number;
  loyaltyPointsPerUnit?: number;
  loyaltyPointsRedeemed?: number;
}): Promise<{ saleId: string; invoiceNumber: string }> {
  const actorUid = auth.currentUser?.uid || '';
  const actorName = auth.currentUser?.displayName || auth.currentUser?.email || 'Cashier';
  const actorEmail = auth.currentUser?.email || 'staff@smartmart.pk';
  if (!actorUid) throw new Error('Staff sign-in required for POS');
  if (!params.items.length) throw new Error('Invalid POS bill: add at least one product.');
  if (
    params.discountAmount < 0 ||
    params.taxAmount < 0 ||
    params.paidCash < 0 ||
    params.paidBank < 0 ||
    params.paidWallet < 0 ||
    params.creditAmount < 0 ||
    params.items.some((item) => item.quantity <= 0 || item.unitPrice < 0)
  ) {
    throw new Error('Invalid POS amounts: quantities must be positive and amounts non-negative.');
  }

  const saleId = makeId('sale');
  const invoiceNumber = `INV-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`;
  const invoiceId = makeId('inv');
  const dateISO = getKarachiDateISO();

  try {
    await runTransaction(db, async (tx) => {
      // 1. Read all products & costs first (Firestore requires all reads before writes)
      const productSnaps = await Promise.all(
        params.items.map((item) => tx.get(doc(db, 'products', item.productId))),
      );
      const costSnaps = await Promise.all(
        params.items.map((item) => tx.get(doc(db, 'productCosts', item.productId))),
      );

      let customerSnap = null;
      if (params.customerId) {
        customerSnap = await tx.get(doc(db, 'customers', params.customerId));
        if (!customerSnap.exists()) {
          throw new Error('Selected customer account was not found.');
        }
        if ((customerSnap.data() as Omit<Customer, 'id'>).businessId !== params.businessId) {
          throw new Error('Cross-tenant customer access blocked.');
        }
      }

      let subtotal = 0;
      const resolvedItems: {
        productId: string;
        productName: string;
        unit: string;
        quantity: number;
        unitPrice: number;
        purchaseCost: number;
        lineTotal: number;
        previousQty: number;
        newQty: number;
        popularityScore: number;
      }[] = [];

      for (let i = 0; i < params.items.length; i++) {
        const reqItem = params.items[i];
        const snap = productSnaps[i];
        if (!snap.exists()) {
          throw new Error(`Product ${reqItem.productId} no longer exists.`);
        }
        const prod = snap.data() as Omit<Product, 'id'>;
        if (prod.businessId !== params.businessId) {
          throw new Error('Cross-tenant product access blocked.');
        }
        if (prod.stockQty < reqItem.quantity) {
          throw new Error(
            `Insufficient stock for ${prod.name}. Available: ${prod.stockQty} ${prod.unit}`,
          );
        }
        const costData = costSnaps[i].exists() ? (costSnaps[i].data() as ProductCost) : null;
        const lineTotal = roundPKR(reqItem.quantity * reqItem.unitPrice);
        subtotal = roundPKR(subtotal + lineTotal);
        resolvedItems.push({
          productId: reqItem.productId,
          productName: prod.name,
          unit: prod.unit,
          quantity: roundQty(reqItem.quantity),
          unitPrice: roundPKR(reqItem.unitPrice),
          purchaseCost: roundPKR(costData?.purchaseCost ?? 0),
          lineTotal,
          previousQty: roundQty(prod.stockQty),
          newQty: roundQty(prod.stockQty - reqItem.quantity),
          popularityScore: (prod.popularityScore ?? 0) + 1,
        });
      }

      const discountAmount = Math.min(subtotal, roundPKR(params.discountAmount));
      const taxAmount = roundPKR(params.taxAmount);
      const totalAmount = Math.max(0, roundPKR(subtotal - discountAmount + taxAmount));

      const paymentResolved = resolveAndValidatePosPayments({
        paymentMethod: params.paymentMethod,
        grandTotal: totalAmount,
        paidCash: params.paidCash,
        paidBank: params.paidBank,
        paidWallet: params.paidWallet,
        creditAmount: params.creditAmount,
        cashTendered: params.cashTendered,
        hasCustomer: Boolean(params.customerId),
      });

      let loyaltyPointsEarned = 0;
      if (
        params.customerId &&
        params.loyaltySpendUnit &&
        params.loyaltySpendUnit > 0 &&
        params.loyaltyPointsPerUnit &&
        params.loyaltyPointsPerUnit > 0 &&
        totalAmount > 0
      ) {
        loyaltyPointsEarned =
          Math.floor(totalAmount / params.loyaltySpendUnit) * params.loyaltyPointsPerUnit;
      }

      const requestedRedeemed = Math.max(0, Math.floor(params.loyaltyPointsRedeemed ?? 0));
      let actualRedeemed = 0;
      if (params.customerId && customerSnap?.exists()) {
        const cust = customerSnap.data() as Omit<Customer, 'id'>;
        if (requestedRedeemed > cust.loyaltyPoints) {
          throw new Error('Redeemed loyalty points exceed customer available balance.');
        }
        actualRedeemed = requestedRedeemed;
      }

      const walletCh: 'easypaisa' | 'jazzcash' | undefined =
        paymentResolved.paidWallet > 0
          ? params.paymentMethod === 'jazzcash'
            ? 'jazzcash'
            : params.paymentMethod === 'easypaisa'
              ? 'easypaisa'
              : params.walletChannel || 'easypaisa'
          : undefined;

      // 2. Write product stock updates & stockMovements & saleItems
      for (const item of resolvedItems) {
        tx.update(doc(db, 'products', item.productId), {
          stockQty: item.newQty,
          popularityScore: item.popularityScore,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'stockMovements', makeId('stk')), {
          businessId: params.businessId,
          productId: item.productId,
          productName: item.productName,
          type: 'sold',
          quantityDelta: -item.quantity,
          previousQty: item.previousQty,
          newQty: item.newQty,
          reason: `POS Sale ${invoiceNumber}`,
          referenceId: saleId,
          actorUid,
          createdAt: serverTimestamp(),
        });

        tx.set(doc(db, 'saleItems', makeId('sitem')), {
          businessId: params.businessId,
          saleId,
          productId: item.productId,
          productName: item.productName,
          unit: item.unit,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          purchaseCost: item.purchaseCost,
          lineTotal: item.lineTotal,
          createdAt: serverTimestamp(),
        });
      }

      // 3. Create Sale & Invoice
      tx.set(doc(db, 'sales', saleId), {
        businessId: params.businessId,
        invoiceNumber,
        ...(params.customerId ? { customerId: params.customerId } : {}),
        customerName: params.customerName || 'Walk-in Customer',
        cashierUid: actorUid,
        cashierName: actorName,
        subtotal,
        discountAmount,
        taxAmount,
        totalAmount,
        paidCash: paymentResolved.paidCash,
        paidBank: paymentResolved.paidBank,
        paidWallet: paymentResolved.paidWallet,
        creditAmount: paymentResolved.creditAmount,
        paymentMethod: params.paymentMethod,
        ...(walletCh ? { walletChannel: walletCh } : {}),
        status: 'completed',
        loyaltyPointsEarned,
        loyaltyPointsRedeemed: actualRedeemed,
        itemsCount: roundQty(resolvedItems.reduce((a, b) => a + b.quantity, 0)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'invoices', invoiceId), {
        businessId: params.businessId,
        invoiceNumber,
        saleId,
        customerName: params.customerName || 'Walk-in Customer',
        ...(params.customerPhone ? { customerPhone: params.customerPhone } : {}),
        subtotal,
        discountAmount,
        taxAmount,
        totalAmount,
        amountPaid: paymentResolved.amountPaid,
        remainingBalance: paymentResolved.creditAmount,
        ...(params.cashTendered !== undefined && params.cashTendered > 0
          ? {
              cashTendered: roundPKR(params.cashTendered),
              changeReturned: paymentResolved.changeReturned,
            }
          : {}),
        paymentMethod: params.paymentMethod,
        items: resolvedItems.map((i) => ({
          productId: i.productId,
          name: i.productName,
          unit: i.unit,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          lineTotal: i.lineTotal,
        })),
        createdAt: serverTimestamp(),
      });

      // 4. Separate Cashbook entries for Cash / Bank / Digital Wallet (NEVER credit!)
      if (paymentResolved.paidCash > 0) {
        tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
          businessId: params.businessId,
          date: dateISO,
          type: 'cash_sale',
          direction: 'in',
          channel: 'cash',
          amount: paymentResolved.paidCash,
          description: `POS Cash Sale ${invoiceNumber}`,
          referenceId: saleId,
          actorUid,
          createdAt: serverTimestamp(),
        });
      }
      if (paymentResolved.paidBank > 0) {
        tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
          businessId: params.businessId,
          date: dateISO,
          type: 'cash_sale',
          direction: 'in',
          channel: 'bank',
          amount: paymentResolved.paidBank,
          description: `POS Bank Sale ${invoiceNumber}`,
          referenceId: saleId,
          actorUid,
          createdAt: serverTimestamp(),
        });
      }
      if (paymentResolved.paidWallet > 0) {
        tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
          businessId: params.businessId,
          date: dateISO,
          type: 'cash_sale',
          direction: 'in',
          channel: walletCh || 'easypaisa',
          amount: paymentResolved.paidWallet,
          description: `POS Wallet Sale ${invoiceNumber}`,
          referenceId: saleId,
          actorUid,
          createdAt: serverTimestamp(),
        });
      }

      // 5. Customer Khata & Loyalty updates
      if (params.customerId && customerSnap && customerSnap.exists()) {
        const cust = customerSnap.data() as Omit<Customer, 'id'>;
        const nextCust = calculateCustomerKhataSaleUpdate(cust, {
          totalAmount,
          amountPaid: paymentResolved.amountPaid,
          creditAmount: paymentResolved.creditAmount,
          loyaltyPointsEarned,
          loyaltyPointsRedeemed: actualRedeemed,
        });

        tx.update(doc(db, 'customers', params.customerId), {
          totalPurchases: nextCust.newPurchases,
          totalPaid: nextCust.newPaid,
          outstandingBalance: nextCust.newBalance,
          loyaltyPoints: nextCust.newPoints,
          updatedAt: serverTimestamp(),
        });

        if (paymentResolved.creditAmount > 0) {
          tx.set(doc(db, 'customerLedger', makeId('cled')), {
            businessId: params.businessId,
            customerId: params.customerId,
            customerName: cust.name,
            type: 'credit_sale',
            amount: paymentResolved.creditAmount,
            paymentMode: 'credit',
            referenceId: saleId,
            notes: `POS Credit Invoice ${invoiceNumber}`,
            balanceAfter: nextCust.newBalance,
            actorUid,
            createdAt: serverTimestamp(),
          });
        }

        if (loyaltyPointsEarned > 0) {
          tx.set(doc(db, 'loyaltyTransactions', `${params.businessId}_${saleId}_earn`), {
            businessId: params.businessId,
            customerId: params.customerId,
            customerPhone: cust.phone,
            saleId,
            type: 'earn',
            points: loyaltyPointsEarned,
            amount: totalAmount,
            notes: `Earned on ${invoiceNumber}`,
            actorUid,
            createdAt: serverTimestamp(),
          });
        }

        if (actualRedeemed > 0) {
          tx.set(doc(db, 'loyaltyTransactions', `${params.businessId}_${saleId}_redeem`), {
            businessId: params.businessId,
            customerId: params.customerId,
            customerPhone: cust.phone,
            saleId,
            type: 'redeem',
            points: actualRedeemed,
            amount: actualRedeemed,
            notes: `Redeemed on ${invoiceNumber}`,
            actorUid,
            createdAt: serverTimestamp(),
          });
        }
      }

      // 6. Audit Log
      tx.set(doc(db, 'auditLogs', makeId('log')), {
        businessId: params.businessId,
        actorUid,
        actorEmail,
        action: 'pos_sale_completed',
        entityType: 'sale',
        entityId: saleId,
        summary: `Completed POS sale ${invoiceNumber} for Rs. ${totalAmount} (${params.paymentMethod})`,
        createdAt: serverTimestamp(),
      });
    });

    return { saleId, invoiceNumber };
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.WRITE, `sales/${saleId}`);
  }
}

export async function reversePosSale(params: {
  businessId: string;
  saleId: string;
  reason?: string;
}): Promise<void> {
  const actorUid = auth.currentUser?.uid || '';
  const actorEmail = auth.currentUser?.email || '';
  if (!actorUid) throw new Error('Staff authentication required');
  const dateISO = getKarachiDateISO();

  try {
    const allItemsSnap = await getDocs(
      query(collection(db, 'saleItems'), where('businessId', '==', params.businessId), limit(1000)),
    );
    const items = allItemsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SaleItem, 'id'>) }))
      .filter((i) => i.saleId === params.saleId);

    await runTransaction(db, async (tx) => {
      const saleRef = doc(db, 'sales', params.saleId);
      const saleSnap = await tx.get(saleRef);
      if (!saleSnap.exists()) throw new Error('Sale record not found.');
      const sale = saleSnap.data() as Omit<Sale, 'id'>;
      if (sale.businessId !== params.businessId) {
        throw new Error('Cross-tenant sale reversal blocked.');
      }
      if (sale.status === 'reversed') {
        throw new Error(`Invoice ${sale.invoiceNumber} is already reversed.`);
      }

      const prodSnaps = await Promise.all(
        items.map((item) => tx.get(doc(db, 'products', item.productId))),
      );

      let custSnap = null;
      if (sale.customerId) {
        custSnap = await tx.get(doc(db, 'customers', sale.customerId));
      }

      // Restore product inventory & write stock movements
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const snap = prodSnaps[i];
        if (!snap.exists()) continue;
        const prod = snap.data() as Omit<Product, 'id'>;
        if (prod.businessId !== params.businessId) {
          throw new Error('Cross-tenant product reversal blocked.');
        }
        const prevQty = roundQty(prod.stockQty);
        const newQty = roundQty(prevQty + item.quantity);

        tx.update(doc(db, 'products', item.productId), {
          stockQty: newQty,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'stockMovements', makeId('stk')), {
          businessId: params.businessId,
          productId: item.productId,
          productName: prod.name,
          type: 'returned',
          quantityDelta: item.quantity,
          previousQty: prevQty,
          newQty,
          reason: `Reversal of ${sale.invoiceNumber}${params.reason ? ` (${params.reason})` : ''}`,
          referenceId: params.saleId,
          actorUid,
          createdAt: serverTimestamp(),
        });
      }

      // Refund cashbook outflows for non-credit paid channels
      if (sale.paidCash > 0) {
        tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
          businessId: params.businessId,
          date: dateISO,
          type: 'refund',
          direction: 'out',
          channel: 'cash',
          amount: roundPKR(sale.paidCash),
          description: `Refund reversed POS invoice ${sale.invoiceNumber}`,
          referenceId: params.saleId,
          actorUid,
          createdAt: serverTimestamp(),
        });
      }
      if (sale.paidBank > 0) {
        tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
          businessId: params.businessId,
          date: dateISO,
          type: 'refund',
          direction: 'out',
          channel: 'bank',
          amount: roundPKR(sale.paidBank),
          description: `Bank refund reversed invoice ${sale.invoiceNumber}`,
          referenceId: params.saleId,
          actorUid,
          createdAt: serverTimestamp(),
        });
      }
      if (sale.paidWallet > 0) {
        tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
          businessId: params.businessId,
          date: dateISO,
          type: 'refund',
          direction: 'out',
          channel:
            sale.walletChannel || (sale.paymentMethod === 'jazzcash' ? 'jazzcash' : 'easypaisa'),
          amount: roundPKR(sale.paidWallet),
          description: `Wallet refund reversed invoice ${sale.invoiceNumber}`,
          referenceId: params.saleId,
          actorUid,
          createdAt: serverTimestamp(),
        });
      }

      // Reverse customer Khata & loyalty balances
      if (sale.customerId && custSnap && custSnap.exists()) {
        const cust = custSnap.data() as Omit<Customer, 'id'>;
        if (cust.businessId !== params.businessId) {
          throw new Error('Cross-tenant customer reversal blocked.');
        }
        const paidBack = roundPKR(sale.paidCash + sale.paidBank + sale.paidWallet);
        const newPurchases = Math.max(0, roundPKR(cust.totalPurchases - sale.totalAmount));
        const newPaid = Math.max(0, roundPKR(cust.totalPaid - paidBack));
        const newBalance = Math.max(0, roundPKR(cust.outstandingBalance - sale.creditAmount));
        const newPoints = Math.max(
          0,
          Math.floor(
            cust.loyaltyPoints - (sale.loyaltyPointsEarned ?? 0) + (sale.loyaltyPointsRedeemed ?? 0),
          ),
        );

        tx.update(doc(db, 'customers', sale.customerId), {
          totalPurchases: newPurchases,
          totalPaid: newPaid,
          outstandingBalance: newBalance,
          loyaltyPoints: newPoints,
          updatedAt: serverTimestamp(),
        });

        if (sale.creditAmount > 0) {
          tx.set(doc(db, 'customerLedger', makeId('cled')), {
            businessId: params.businessId,
            customerId: sale.customerId,
            customerName: cust.name,
            type: 'adjustment',
            amount: roundPKR(sale.creditAmount),
            paymentMode: 'reversal',
            referenceId: params.saleId,
            notes: `Reversed Khata charge for ${sale.invoiceNumber}`,
            balanceAfter: newBalance,
            actorUid,
            createdAt: serverTimestamp(),
          });
        }
      }

      tx.update(saleRef, {
        status: 'reversed',
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auditLogs', makeId('log')), {
        businessId: params.businessId,
        actorUid,
        actorEmail,
        action: 'pos_sale_reversed',
        entityType: 'sale',
        entityId: params.saleId,
        summary: `Reversed invoice ${sale.invoiceNumber} (Rs. ${sale.totalAmount})${params.reason ? `: ${params.reason}` : ''}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.UPDATE, `sales/${params.saleId}`);
  }
}

export async function updateOnlineOrderStatus(
  businessId: string,
  orderNumber: string,
  status: OrderStatus,
  paymentStatus: Order['paymentStatus'],
): Promise<void> {
  const actorUid = auth.currentUser?.uid || 'system';
  const actorEmail = auth.currentUser?.email || 'staff';
  try {
    const orderRef = doc(db, 'orders', orderNumber);
    const snap = await getDoc(orderRef);
    if (!snap.exists()) throw new Error('Order not found.');
    const order = snap.data() as Omit<Order, 'id'>;
    if (order.businessId !== businessId) {
      throw new Error('Cross-tenant order update blocked.');
    }

    const batch = writeBatch(db);
    batch.update(orderRef, {
      status,
      paymentStatus,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'orderTracking', orderNumber), {
      status,
      paymentStatus,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'auditLogs', makeId('log')), {
      businessId,
      actorUid,
      actorEmail,
      action: 'order_status_updated',
      entityType: 'order',
      entityId: orderNumber,
      summary: `Order ${orderNumber} updated to ${status} (${paymentStatus})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderNumber}`);
  }
}

export async function fulfillOnlineOrderAsSale(params: {
  businessId: string;
  orderNumber: string;
}): Promise<{ saleId: string; invoiceNumber: string }> {
  const actorUid = auth.currentUser?.uid || '';
  const actorName = auth.currentUser?.displayName || auth.currentUser?.email || 'Staff';
  const actorEmail = auth.currentUser?.email || 'staff@smartmart.pk';
  if (!actorUid) throw new Error('Staff authentication required');

  const saleId = makeId('sale');
  const invoiceNumber = `INV-ORD-${params.orderNumber.replace(/[^A-Z0-9-]/gi, '').slice(-10)}`;
  const invoiceId = makeId('inv');
  const dateISO = getKarachiDateISO();

  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', params.orderNumber);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      const order = orderSnap.data() as Omit<Order, 'id'>;
      if (order.businessId !== params.businessId) {
        throw new Error('Cross-tenant order fulfillment blocked.');
      }
      if (order.status === 'cancelled') {
        throw new Error('Cancelled orders cannot be converted into a completed sale.');
      }
      if (order.notes?.includes('[Converted Sale:')) {
        throw new Error(`Order ${params.orderNumber} has already been converted to an invoice.`);
      }

      const prodSnaps = await Promise.all(
        order.items.map((item) => tx.get(doc(db, 'products', item.productId))),
      );
      const costSnaps = await Promise.all(
        order.items.map((item) => tx.get(doc(db, 'productCosts', item.productId))),
      );

      const resolvedItems: {
        productId: string;
        productName: string;
        unit: string;
        quantity: number;
        unitPrice: number;
        purchaseCost: number;
        lineTotal: number;
        previousQty: number;
        newQty: number;
        popularityScore: number;
      }[] = [];

      for (let i = 0; i < order.items.length; i++) {
        const line = order.items[i];
        const snap = prodSnaps[i];
        if (!snap.exists()) {
          throw new Error(`Product ${line.name} no longer exists in catalog.`);
        }
        const prod = snap.data() as Omit<Product, 'id'>;
        if (prod.businessId !== params.businessId) {
          throw new Error('Cross-tenant product access blocked.');
        }
        if (prod.stockQty < line.quantity) {
          throw new Error(
            `Insufficient stock for ${prod.name}. Available: ${prod.stockQty} ${prod.unit}`,
          );
        }
        const costData = costSnaps[i].exists() ? (costSnaps[i].data() as ProductCost) : null;
        resolvedItems.push({
          productId: line.productId,
          productName: prod.name,
          unit: prod.unit,
          quantity: roundQty(line.quantity),
          unitPrice: roundPKR(line.unitPrice),
          purchaseCost: roundPKR(costData?.purchaseCost ?? 0),
          lineTotal: roundPKR(line.lineTotal),
          previousQty: roundQty(prod.stockQty),
          newQty: roundQty(prod.stockQty - line.quantity),
          popularityScore: (prod.popularityScore ?? 0) + 1,
        });
      }

      const subtotal = roundPKR(order.subtotal);
      const discountAmount = Math.min(subtotal, roundPKR(order.discountAmount ?? 0));
      const deliveryFeeAsTax = Math.max(0, roundPKR(order.deliveryFee));
      const totalAmount = roundPKR(order.totalAmount);

      let saleMethod: SalePaymentMethod = 'cash';
      let paidCash = 0;
      let paidBank = 0;
      let paidWallet = 0;
      let walletCh: 'easypaisa' | 'jazzcash' | undefined;
      let cbChannel: CashbookEntry['channel'] = 'cash';

      if (order.paymentMethod === 'bank_transfer') {
        saleMethod = 'bank_transfer';
        paidBank = totalAmount;
        cbChannel = 'bank';
      } else if (order.paymentMethod === 'easypaisa') {
        saleMethod = 'easypaisa';
        paidWallet = totalAmount;
        walletCh = 'easypaisa';
        cbChannel = 'easypaisa';
      } else if (order.paymentMethod === 'jazzcash') {
        saleMethod = 'jazzcash';
        paidWallet = totalAmount;
        walletCh = 'jazzcash';
        cbChannel = 'jazzcash';
      } else {
        saleMethod = 'cash';
        paidCash = totalAmount;
        cbChannel = 'cash';
      }

      for (const item of resolvedItems) {
        tx.update(doc(db, 'products', item.productId), {
          stockQty: item.newQty,
          popularityScore: item.popularityScore,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'stockMovements', makeId('stk')), {
          businessId: params.businessId,
          productId: item.productId,
          productName: item.productName,
          type: 'sold',
          quantityDelta: -item.quantity,
          previousQty: item.previousQty,
          newQty: item.newQty,
          reason: `Online Order ${params.orderNumber} (${invoiceNumber})`,
          referenceId: saleId,
          actorUid,
          createdAt: serverTimestamp(),
        });

        tx.set(doc(db, 'saleItems', makeId('sitem')), {
          businessId: params.businessId,
          saleId,
          productId: item.productId,
          productName: item.productName,
          unit: item.unit,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          purchaseCost: item.purchaseCost,
          lineTotal: item.lineTotal,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'sales', saleId), {
        businessId: params.businessId,
        invoiceNumber,
        customerName: order.customerName,
        cashierUid: actorUid,
        cashierName: actorName,
        subtotal,
        discountAmount,
        taxAmount: deliveryFeeAsTax,
        totalAmount,
        paidCash,
        paidBank,
        paidWallet,
        creditAmount: 0,
        paymentMethod: saleMethod,
        ...(walletCh ? { walletChannel: walletCh } : {}),
        status: 'completed',
        loyaltyPointsEarned: 0,
        loyaltyPointsRedeemed: 0,
        itemsCount: roundQty(order.itemsCount),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'invoices', invoiceId), {
        businessId: params.businessId,
        invoiceNumber,
        saleId,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        subtotal,
        discountAmount,
        taxAmount: deliveryFeeAsTax,
        totalAmount,
        amountPaid: totalAmount,
        remainingBalance: 0,
        paymentMethod: saleMethod,
        items: resolvedItems.map((i) => ({
          productId: i.productId,
          name: i.productName,
          unit: i.unit,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          lineTotal: i.lineTotal,
        })),
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
        businessId: params.businessId,
        date: dateISO,
        type: 'cash_sale',
        direction: 'in',
        channel: cbChannel,
        amount: totalAmount,
        description: `Online Order ${params.orderNumber} Settled (${invoiceNumber})`,
        referenceId: saleId,
        actorUid,
        createdAt: serverTimestamp(),
      });

      const tag = `[Converted Sale: ${invoiceNumber}]`;
      const baseNotes = (order.notes || '').trim();
      const updatedNotes = baseNotes
        ? `${baseNotes.slice(0, 350)} ${tag}`.trim()
        : tag;

      tx.update(orderRef, {
        status: 'delivered',
        paymentStatus: 'paid',
        notes: updatedNotes,
        updatedAt: serverTimestamp(),
      });
      tx.update(doc(db, 'orderTracking', params.orderNumber), {
        status: 'delivered',
        paymentStatus: 'paid',
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auditLogs', makeId('log')), {
        businessId: params.businessId,
        actorUid,
        actorEmail,
        action: 'order_fulfilled_to_sale',
        entityType: 'order',
        entityId: params.orderNumber,
        summary: `Converted order ${params.orderNumber} into invoice ${invoiceNumber} (Rs. ${totalAmount})`,
        createdAt: serverTimestamp(),
      });
    });

    return { saleId, invoiceNumber };
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.WRITE, `orders/${params.orderNumber}`);
  }
}

// ============================================================================
// CUSTOMERS & KHATA LEDGER
// ============================================================================

export async function createCustomer(
  businessId: string,
  data: { name: string; phone: string; address?: string; city?: string },
): Promise<string> {
  const id = makeId('cust');
  try {
    await setDoc(doc(db, 'customers', id), {
      businessId,
      name: data.name,
      phone: data.phone,
      address: data.address || '',
      city: data.city || '',
      totalPurchases: 0,
      totalPaid: 0,
      outstandingBalance: 0,
      loyaltyPoints: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customers/${id}`);
  }
}

export async function updateCustomer(
  businessId: string,
  customerId: string,
  data: { name: string; phone: string; address?: string; city?: string },
): Promise<void> {
  try {
    const custRef = doc(db, 'customers', customerId);
    const snap = await getDoc(custRef);
    if (!snap.exists()) throw new Error('Customer not found.');
    if ((snap.data() as Customer).businessId !== businessId) {
      throw new Error('Cross-tenant customer edit blocked.');
    }
    await updateDoc(custRef, {
      name: data.name,
      phone: data.phone,
      address: data.address || '',
      city: data.city || '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.UPDATE, `customers/${customerId}`);
  }
}

export async function recordCustomerKhataPayment(params: {
  businessId: string;
  customerId: string;
  amount: number;
  paymentMode: 'cash' | 'bank' | 'easypaisa' | 'jazzcash';
  notes?: string;
}): Promise<void> {
  const actorUid = auth.currentUser?.uid || '';
  const actorEmail = auth.currentUser?.email || '';
  if (!actorUid) throw new Error('Staff authentication required');
  const dateISO = getKarachiDateISO();

  try {
    await runTransaction(db, async (tx) => {
      const custRef = doc(db, 'customers', params.customerId);
      const snap = await tx.get(custRef);
      if (!snap.exists()) throw new Error('Customer not found');
      const cust = snap.data() as Omit<Customer, 'id'>;
      if (cust.businessId !== params.businessId) {
        throw new Error('Cross-tenant customer access blocked.');
      }

      const calc = calculateCustomerKhataCollection(cust, params.amount);

      tx.update(custRef, {
        totalPaid: calc.newPaid,
        outstandingBalance: calc.newBalance,
        updatedAt: serverTimestamp(),
      });

      const ledId = makeId('cled');
      tx.set(doc(db, 'customerLedger', ledId), {
        businessId: params.businessId,
        customerId: params.customerId,
        customerName: cust.name,
        type: 'payment',
        amount: calc.applied,
        paymentMode: params.paymentMode,
        referenceId: ledId,
        notes: params.notes || 'Khata payment received',
        balanceAfter: calc.newBalance,
        actorUid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
        businessId: params.businessId,
        date: dateISO,
        type: 'customer_collection',
        direction: 'in',
        channel: params.paymentMode,
        amount: calc.applied,
        description: `Khata collection from ${cust.name}`,
        referenceId: ledId,
        actorUid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auditLogs', makeId('log')), {
        businessId: params.businessId,
        actorUid,
        actorEmail,
        action: 'khata_payment_received',
        entityType: 'customer',
        entityId: params.customerId,
        summary: `Received Rs. ${calc.applied} from ${cust.name} (${params.paymentMode})`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.UPDATE, `customers/${params.customerId}`);
  }
}

// ============================================================================
// SUPPLIERS & PURCHASES
// ============================================================================

export async function createSupplier(
  businessId: string,
  data: Omit<Supplier, 'id' | 'businessId' | 'totalPurchases' | 'totalPaid' | 'outstandingPayable' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeId('sup');
  try {
    await setDoc(doc(db, 'suppliers', id), {
      businessId,
      ...data,
      totalPurchases: 0,
      totalPaid: 0,
      outstandingPayable: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `suppliers/${id}`);
  }
}

export async function updateSupplier(
  businessId: string,
  supplierId: string,
  data: {
    name: string;
    contactPerson?: string;
    phone: string;
    city?: string;
    address?: string;
    nextDueDate?: string;
    notes?: string;
  },
): Promise<void> {
  try {
    const supRef = doc(db, 'suppliers', supplierId);
    const snap = await getDoc(supRef);
    if (!snap.exists()) throw new Error('Supplier not found.');
    if ((snap.data() as Supplier).businessId !== businessId) {
      throw new Error('Cross-tenant supplier edit blocked.');
    }
    await updateDoc(supRef, {
      name: data.name,
      contactPerson: data.contactPerson || '',
      phone: data.phone,
      city: data.city || '',
      address: data.address || '',
      ...(data.nextDueDate ? { nextDueDate: data.nextDueDate } : {}),
      notes: data.notes || '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.UPDATE, `suppliers/${supplierId}`);
  }
}

export async function recordSupplierPurchase(params: {
  businessId: string;
  supplierId: string;
  invoiceRef: string;
  productId: string;
  quantity: number;
  unitCost: number;
  paidAmount: number;
  paymentMode: 'cash' | 'bank_transfer' | 'credit' | 'cheque';
  upfrontChannel?: 'cash' | 'bank';
  dueDate?: string;
  notes?: string;
}): Promise<void> {
  const actorUid = auth.currentUser?.uid || '';
  const actorEmail = auth.currentUser?.email || '';
  if (!actorUid) throw new Error('Staff authentication required');

  const purchaseId = makeId('pur');
  const dateISO = getKarachiDateISO();

  try {
    await runTransaction(db, async (tx) => {
      const supRef = doc(db, 'suppliers', params.supplierId);
      const prodRef = doc(db, 'products', params.productId);
      const costRef = doc(db, 'productCosts', params.productId);

      const [supSnap, prodSnap] = await Promise.all([tx.get(supRef), tx.get(prodRef)]);
      if (!supSnap.exists()) throw new Error('Supplier not found');
      if (!prodSnap.exists()) throw new Error('Product not found');

      const sup = supSnap.data() as Omit<Supplier, 'id'>;
      const prod = prodSnap.data() as Omit<Product, 'id'>;
      if (sup.businessId !== params.businessId || prod.businessId !== params.businessId) {
        throw new Error('Cross-tenant supplier or product access blocked.');
      }

      const calc = calculateSupplierPurchaseUpdate(sup, {
        quantity: params.quantity,
        unitCost: params.unitCost,
        paidAmount: params.paidAmount,
      });

      const qty = roundQty(params.quantity);
      const prevQty = roundQty(prod.stockQty);
      const newStockQty = roundQty(prevQty + qty);

      tx.update(supRef, {
        totalPurchases: calc.newTotalPurchases,
        totalPaid: calc.newTotalPaid,
        outstandingPayable: calc.newPayable,
        ...(params.dueDate ? { nextDueDate: params.dueDate } : {}),
        updatedAt: serverTimestamp(),
      });

      tx.update(prodRef, {
        stockQty: newStockQty,
        updatedAt: serverTimestamp(),
      });

      tx.set(
        costRef,
        {
          businessId: params.businessId,
          productId: params.productId,
          purchaseCost: roundPKR(params.unitCost),
          supplierId: params.supplierId,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      tx.set(doc(db, 'purchases', purchaseId), {
        businessId: params.businessId,
        invoiceRef: params.invoiceRef,
        supplierId: params.supplierId,
        supplierName: sup.name,
        totalAmount: calc.totalAmount,
        paidAmount: calc.paidAmount,
        paymentMode: params.paymentMode,
        ...(params.dueDate ? { dueDate: params.dueDate } : {}),
        ...(params.notes ? { notes: params.notes } : {}),
        itemsCount: qty,
        actorUid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'stockMovements', makeId('stk')), {
        businessId: params.businessId,
        productId: params.productId,
        productName: prod.name,
        type: 'received',
        quantityDelta: qty,
        previousQty: prevQty,
        newQty: newStockQty,
        reason: `Purchase ${params.invoiceRef} from ${sup.name}`,
        referenceId: purchaseId,
        actorUid,
        createdAt: serverTimestamp(),
      });

      // 1. Purchase ledger entry
      tx.set(doc(db, 'supplierLedger', makeId('sled')), {
        businessId: params.businessId,
        supplierId: params.supplierId,
        supplierName: sup.name,
        type: 'purchase',
        amount: calc.totalAmount,
        paymentMode: params.paymentMode,
        ...(params.dueDate ? { dueDate: params.dueDate } : {}),
        notes: `Bill ${params.invoiceRef}: ${qty} ${prod.unit} ${prod.name}`,
        balanceAfter: calc.balanceAfterBill,
        actorUid,
        createdAt: serverTimestamp(),
      });

      // 2. If any upfront payment was made (cash, bank_transfer, or partial payment on credit/cheque),
      // write both the supplier ledger payment entry AND the cashbook outflow.
      if (calc.paidAmount > 0) {
        const cashbookChannel: 'cash' | 'bank' =
          params.paymentMode === 'bank_transfer' || params.paymentMode === 'cheque'
            ? 'bank'
            : params.upfrontChannel || 'cash';

        tx.set(doc(db, 'supplierLedger', makeId('sled')), {
          businessId: params.businessId,
          supplierId: params.supplierId,
          supplierName: sup.name,
          type: 'payment',
          amount: calc.paidAmount,
          paymentMode: cashbookChannel,
          notes: `Upfront payment for Bill ${params.invoiceRef}`,
          balanceAfter: calc.newPayable,
          actorUid,
          createdAt: serverTimestamp(),
        });

        tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
          businessId: params.businessId,
          date: dateISO,
          type: 'cash_purchase',
          direction: 'out',
          channel: cashbookChannel,
          amount: calc.paidAmount,
          description: `Purchase paid to ${sup.name} (${params.invoiceRef})`,
          referenceId: purchaseId,
          actorUid,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'auditLogs', makeId('log')), {
        businessId: params.businessId,
        actorUid,
        actorEmail,
        action: 'purchase_recorded',
        entityType: 'purchase',
        entityId: purchaseId,
        summary: `Recorded purchase ${params.invoiceRef} from ${sup.name} for Rs. ${calc.totalAmount} (Paid Rs. ${calc.paidAmount})`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.WRITE, `purchases/${purchaseId}`);
  }
}

export async function recordSupplierPayment(params: {
  businessId: string;
  supplierId: string;
  amount: number;
  paymentMode: 'cash' | 'bank' | 'easypaisa' | 'jazzcash';
  chequeNumber?: string;
  notes?: string;
}): Promise<void> {
  const actorUid = auth.currentUser?.uid || '';
  const actorEmail = auth.currentUser?.email || '';
  if (!actorUid) throw new Error('Staff authentication required');
  const dateISO = getKarachiDateISO();

  try {
    await runTransaction(db, async (tx) => {
      const supRef = doc(db, 'suppliers', params.supplierId);
      const snap = await tx.get(supRef);
      if (!snap.exists()) throw new Error('Supplier not found');
      const sup = snap.data() as Omit<Supplier, 'id'>;
      if (sup.businessId !== params.businessId) {
        throw new Error('Cross-tenant supplier payment blocked.');
      }

      const calc = calculateSupplierPaymentUpdate(sup, params.amount);

      tx.update(supRef, {
        totalPaid: calc.newPaid,
        outstandingPayable: calc.newPayable,
        updatedAt: serverTimestamp(),
      });

      const ledId = makeId('sled');
      tx.set(doc(db, 'supplierLedger', ledId), {
        businessId: params.businessId,
        supplierId: params.supplierId,
        supplierName: sup.name,
        type: 'payment',
        amount: calc.applied,
        paymentMode: params.paymentMode,
        ...(params.chequeNumber ? { chequeNumber: params.chequeNumber } : {}),
        notes: params.notes || 'Supplier payment',
        balanceAfter: calc.newPayable,
        actorUid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
        businessId: params.businessId,
        date: dateISO,
        type: 'supplier_payment',
        direction: 'out',
        channel: params.paymentMode,
        amount: calc.applied,
        description: `Paid supplier ${sup.name}`,
        referenceId: ledId,
        actorUid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auditLogs', makeId('log')), {
        businessId: params.businessId,
        actorUid,
        actorEmail,
        action: 'supplier_payment_recorded',
        entityType: 'supplier',
        entityId: params.supplierId,
        summary: `Paid Rs. ${calc.applied} to ${sup.name} via ${params.paymentMode}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.UPDATE, `suppliers/${params.supplierId}`);
  }
}

// ============================================================================
// EXPENSES, CASHBOOK, DAILY CLOSING
// ============================================================================

export async function recordExpense(params: {
  businessId: string;
  category: string;
  title: string;
  amount: number;
  paymentMode: Expense['paymentMode'];
  date: string;
  notes?: string;
}): Promise<string> {
  const actorUid = auth.currentUser?.uid || '';
  const actorEmail = auth.currentUser?.email || '';
  if (!actorUid) throw new Error('Staff authentication required');
  const expId = makeId('exp');
  const channel = params.paymentMode === 'bank_transfer' ? 'bank' : params.paymentMode;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'expenses', expId), {
      businessId: params.businessId,
      category: params.category,
      title: params.title,
      amount: params.amount,
      paymentMode: params.paymentMode,
      date: params.date,
      notes: params.notes || '',
      actorUid,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'cashbookEntries', makeId('cb')), {
      businessId: params.businessId,
      date: params.date,
      type: 'expense',
      direction: 'out',
      channel,
      amount: params.amount,
      description: `Expense (${params.category}): ${params.title}`,
      referenceId: expId,
      actorUid,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'auditLogs', makeId('log')), {
      businessId: params.businessId,
      actorUid,
      actorEmail,
      action: 'expense_recorded',
      entityType: 'expense',
      entityId: expId,
      summary: `Expense ${params.title} Rs. ${params.amount} (${params.paymentMode})`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return expId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${expId}`);
  }
}

export async function addCashbookEntry(params: {
  businessId: string;
  date: string;
  type: CashbookEntry['type'];
  direction: 'in' | 'out';
  channel: CashbookEntry['channel'];
  amount: number;
  description: string;
}): Promise<string> {
  const actorUid = auth.currentUser?.uid || '';
  if (!actorUid) throw new Error('Staff authentication required');
  if (!Number.isFinite(params.amount) || params.amount < 0) {
    throw new Error('Cashbook amount cannot be negative.');
  }
  if (params.type !== 'opening' && params.amount <= 0) {
    throw new Error('Cashbook entry amount must be greater than 0.');
  }
  const resolvedChannel: CashbookEntry['channel'] =
    params.type === 'opening' ? 'cash' : params.channel;

  const id = makeId('cb');
  try {
    await setDoc(doc(db, 'cashbookEntries', id), {
      ...params,
      amount: roundPKR(params.amount),
      channel: resolvedChannel,
      actorUid,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.CREATE, `cashbookEntries/${id}`);
  }
}

export async function recordDailyClosing(params: {
  businessId: string;
  date: string;
  openingCash: number;
  totalCashIn: number;
  totalCashOut: number;
  expectedClosingCash: number;
  actualCountedCash: number;
  notes?: string;
}): Promise<string> {
  const actorUid = auth.currentUser?.uid || '';
  const actorEmail = auth.currentUser?.email || '';
  if (!actorUid) throw new Error('Staff authentication required');
  if (!Number.isFinite(params.actualCountedCash) || params.actualCountedCash < 0) {
    throw new Error('Actual counted cash cannot be negative.');
  }

  const openingCash = roundPKR(params.openingCash);
  const totalCashIn = roundPKR(params.totalCashIn);
  const totalCashOut = roundPKR(params.totalCashOut);
  const recomputedExpected = roundPKR(openingCash + totalCashIn - totalCashOut);
  if (Math.abs(recomputedExpected - roundPKR(params.expectedClosingCash)) > 0.5) {
    throw new Error('Cashbook expected closing calculation mismatch.');
  }
  const actualCountedCash = roundPKR(params.actualCountedCash);
  const difference = roundPKR(actualCountedCash - recomputedExpected);
  const status: DailyClosing['status'] =
    Math.abs(difference) < 0.01 ? 'balanced' : difference > 0 ? 'surplus' : 'shortage';

  const id = makeId('close');
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'dailyClosings'), where('businessId', '==', params.businessId), limit(100)),
    );
    if (existingSnap.docs.some((d) => (d.data() as DailyClosing).date === params.date)) {
      throw new Error(`Daily closing for ${params.date} has already been submitted.`);
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'dailyClosings', id), {
      businessId: params.businessId,
      date: params.date,
      openingCash,
      totalCashIn,
      totalCashOut,
      expectedClosingCash: recomputedExpected,
      actualCountedCash,
      difference,
      status,
      notes: params.notes || '',
      closedByUid: actorUid,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'auditLogs', makeId('log')), {
      businessId: params.businessId,
      actorUid,
      actorEmail,
      action: 'daily_closing_submitted',
      entityType: 'dailyClosing',
      entityId: id,
      summary: `Daily closing ${params.date}: Expected Rs. ${recomputedExpected}, Actual Rs. ${actualCountedCash} (${status})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return id;
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.CREATE, `dailyClosings/${id}`);
  }
}

// ============================================================================
// STAFF, ATTENDANCE, SALARY, INSTALLMENTS, MARKETING
// ============================================================================

export async function saveEmployee(
  businessId: string,
  data: Omit<Employee, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>,
  employeeId?: string,
): Promise<string> {
  const id = employeeId || makeId('emp');
  try {
    const empRef = doc(db, 'employees', id);
    if (employeeId) {
      const snap = await getDoc(empRef);
      if (!snap.exists()) throw new Error('Employee not found.');
      if ((snap.data() as Employee).businessId !== businessId) {
        throw new Error('Cross-tenant employee access blocked.');
      }
      await updateDoc(empRef, {
        ...data,
        monthlySalary: roundPKR(data.monthlySalary),
        perAbsenceDeduction: roundPKR(data.perAbsenceDeduction),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(empRef, {
        businessId,
        ...data,
        monthlySalary: roundPKR(data.monthlySalary),
        perAbsenceDeduction: roundPKR(data.perAbsenceDeduction),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.WRITE, `employees/${id}`);
  }
}

export async function markAttendance(params: {
  businessId: string;
  employeeId: string;
  employeeName: string;
  date: string;
  status: AttendanceRecord['status'];
  notes?: string;
}): Promise<void> {
  const actorUid = auth.currentUser?.uid || '';
  if (!actorUid) throw new Error('Authentication required');
  const id = `${params.businessId}_${params.employeeId}_${params.date}`;
  try {
    const empSnap = await getDoc(doc(db, 'employees', params.employeeId));
    if (!empSnap.exists()) throw new Error('Employee not found.');
    if ((empSnap.data() as Employee).businessId !== params.businessId) {
      throw new Error('Cross-tenant attendance update blocked.');
    }

    const refDoc = doc(db, 'attendance', id);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      await setDoc(refDoc, {
        ...params,
        notes: params.notes || '',
        actorUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(refDoc, {
        status: params.status,
        notes: params.notes || '',
      });
    }
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.WRITE, `attendance/${id}`);
  }
}

export async function recordSalaryPayment(params: {
  businessId: string;
  employeeId: string;
  employeeName: string;
  month: string;
  type: SalaryPayment['type'];
  amount: number;
  paymentMode: SalaryPayment['paymentMode'];
  notes?: string;
}): Promise<string> {
  const actorUid = auth.currentUser?.uid || '';
  const actorEmail = auth.currentUser?.email || '';
  if (!actorUid) throw new Error('Authentication required');
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error('Salary/advance amount must be greater than 0.');
  }
  const id = makeId('salp');
  const dateISO = getKarachiDateISO();
  const channel = params.paymentMode === 'bank_transfer' ? 'bank' : params.paymentMode;
  const amount = roundPKR(params.amount);

  try {
    const empSnap = await getDoc(doc(db, 'employees', params.employeeId));
    if (!empSnap.exists()) throw new Error('Employee record not found.');
    if ((empSnap.data() as Employee).businessId !== params.businessId) {
      throw new Error('Cross-tenant payroll entry blocked.');
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'salaryPayments', id), {
      ...params,
      amount,
      notes: params.notes || '',
      actorUid,
      createdAt: serverTimestamp(),
    });

    if (params.type === 'advance' || params.type === 'salary_payout') {
      batch.set(doc(db, 'cashbookEntries', makeId('cb')), {
        businessId: params.businessId,
        date: dateISO,
        type: 'other_out',
        direction: 'out',
        channel,
        amount,
        description: `Staff ${params.type === 'advance' ? 'Advance' : 'Salary'}: ${params.employeeName}`,
        referenceId: id,
        actorUid,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'auditLogs', makeId('log')), {
      businessId: params.businessId,
      actorUid,
      actorEmail,
      action: `salary_${params.type}`,
      entityType: 'salaryPayment',
      entityId: id,
      summary: `${params.type} Rs. ${amount} for ${params.employeeName} (${params.month})`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return id;
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.CREATE, `salaryPayments/${id}`);
  }
}

export async function createInstallmentPlan(params: {
  businessId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  itemDescription: string;
  totalAmount: number;
  advancePaid: number;
  installmentAmount?: number;
  totalInstallments: number;
  nextDueDate: string;
}): Promise<string> {
  const actorUid = auth.currentUser?.uid || '';
  if (!actorUid) throw new Error('Authentication required');
  const calc = calculateInstallmentCreation({
    totalAmount: params.totalAmount,
    advancePaid: params.advancePaid,
    totalInstallments: params.totalInstallments,
  });
  const id = makeId('inst');
  const dateISO = getKarachiDateISO();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'installments', id), {
      businessId: params.businessId,
      ...(params.customerId ? { customerId: params.customerId } : {}),
      customerName: params.customerName,
      customerPhone: params.customerPhone,
      itemDescription: params.itemDescription,
      totalAmount: roundPKR(params.totalAmount),
      advancePaid: roundPKR(params.advancePaid),
      totalPaid: roundPKR(params.advancePaid),
      remainingAmount: calc.remainingAmount,
      installmentAmount: calc.installmentAmount,
      totalInstallments: Math.max(1, Math.floor(params.totalInstallments)),
      nextDueDate: params.nextDueDate,
      status: calc.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.advancePaid > 0) {
      batch.set(doc(db, 'cashbookEntries', makeId('cb')), {
        businessId: params.businessId,
        date: dateISO,
        type: 'customer_collection',
        direction: 'in',
        channel: 'cash',
        amount: roundPKR(params.advancePaid),
        description: `Installment advance from ${params.customerName}`,
        referenceId: id,
        actorUid,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return id;
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.CREATE, `installments/${id}`);
  }
}

export async function recordInstallmentPayment(params: {
  businessId: string;
  installmentId: string;
  amount: number;
  paymentMode: InstallmentPayment['paymentMode'];
  nextDueDate: string;
  notes?: string;
}): Promise<void> {
  const actorUid = auth.currentUser?.uid || '';
  const actorEmail = auth.currentUser?.email || '';
  if (!actorUid) throw new Error('Authentication required');
  const dateISO = getKarachiDateISO();
  const channel = params.paymentMode === 'bank_transfer' ? 'bank' : params.paymentMode;

  try {
    await runTransaction(db, async (tx) => {
      const instRef = doc(db, 'installments', params.installmentId);
      const snap = await tx.get(instRef);
      if (!snap.exists()) throw new Error('Installment plan not found');
      const inst = snap.data() as Omit<Installment, 'id'>;
      if (inst.businessId !== params.businessId) {
        throw new Error('Cross-tenant installment payment blocked.');
      }
      const calc = calculateInstallmentPaymentUpdate(inst, params.amount);

      tx.update(instRef, {
        totalPaid: calc.newPaid,
        remainingAmount: calc.newRemaining,
        nextDueDate: params.nextDueDate,
        status: calc.newStatus,
        updatedAt: serverTimestamp(),
      });

      const payId = makeId('instp');
      tx.set(doc(db, 'installmentPayments', payId), {
        businessId: params.businessId,
        installmentId: params.installmentId,
        amount: calc.applied,
        paymentMode: params.paymentMode,
        notes: params.notes || '',
        actorUid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'cashbookEntries', makeId('cb')), {
        businessId: params.businessId,
        date: dateISO,
        type: 'customer_collection',
        direction: 'in',
        channel,
        amount: calc.applied,
        description: `Installment payment from ${inst.customerName}`,
        referenceId: payId,
        actorUid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auditLogs', makeId('log')), {
        businessId: params.businessId,
        actorUid,
        actorEmail,
        action: 'installment_payment_recorded',
        entityType: 'installment',
        entityId: params.installmentId,
        summary: `Installment Rs. ${calc.applied} from ${inst.customerName}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.UPDATE, `installments/${params.installmentId}`);
  }
}

export async function saveOffer(
  businessId: string,
  data: Omit<Offer, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>,
  offerId?: string,
): Promise<string> {
  const id = offerId || makeId('off');
  try {
    const offRef = doc(db, 'offers', id);
    if (offerId) {
      const snap = await getDoc(offRef);
      if (!snap.exists()) throw new Error('Offer not found.');
      if ((snap.data() as Offer).businessId !== businessId) {
        throw new Error('Cross-tenant offer access blocked.');
      }
      await updateDoc(offRef, {
        ...data,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(offRef, {
        businessId,
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.WRITE, `offers/${id}`);
  }
}

export async function saveReview(
  businessId: string,
  data: { reviewerName: string; rating: number; comment: string; isPublished: boolean },
): Promise<string> {
  const id = makeId('rev');
  try {
    await setDoc(doc(db, 'reviews', id), {
      businessId,
      ...data,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviews/${id}`);
  }
}

export async function toggleReviewPublished(
  businessId: string,
  reviewId: string,
  isPublished: boolean,
): Promise<void> {
  try {
    const revRef = doc(db, 'reviews', reviewId);
    const snap = await getDoc(revRef);
    if (!snap.exists()) throw new Error('Review not found.');
    if ((snap.data() as Review).businessId !== businessId) {
      throw new Error('Cross-tenant review edit blocked.');
    }
    await updateDoc(revRef, { isPublished });
  } catch (error) {
    rethrowIfDomainError(error);
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

export async function subscribeToNewsletter(businessId: string, email: string): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  const safeKey = normalizedEmail.replace(/[^a-z0-9]/g, '_').slice(0, 64);
  const id = `sub_${businessId}_${safeKey}`.slice(0, 128);
  try {
    await setDoc(doc(db, 'newsletterSubscribers', id), {
      businessId,
      email: normalizedEmail,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `newsletterSubscribers/${id}`);
  }
}

export async function submitContactInquiry(params: {
  businessId: string;
  name: string;
  phone?: string;
  message: string;
}): Promise<string> {
  const id = makeId('inq');
  try {
    await setDoc(doc(db, 'contactInquiries', id), {
      businessId: params.businessId,
      name: params.name.trim(),
      ...(params.phone?.trim() ? { phone: params.phone.trim() } : {}),
      message: params.message.trim(),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `contactInquiries/${id}`);
  }
}

// ============================================================================
// ADMIN COLLECTION QUERIES (TENANT-SCOPED & BOUNDED)
// ============================================================================

export async function fetchTenantCollection<T extends { id: string }>(
  collectionName: string,
  businessId: string,
  maxRows = 150,
): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where('businessId', '==', businessId),
      limit(maxRows),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
    return rows.sort((a, b) => {
      const timeB = toJsDate((b as Record<string, unknown>).createdAt)?.getTime() ?? 0;
      const timeA = toJsDate((a as Record<string, unknown>).createdAt)?.getTime() ?? 0;
      return timeB - timeA;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
  }
}

export type AdminDataset = {
  categories: Category[];
  products: Product[];
  productCosts: Record<string, ProductCost>;
  orders: Order[];
  sales: Sale[];
  saleItems: SaleItem[];
  invoices: Invoice[];
  purchases: Purchase[];
  stockMovements: StockMovement[];
  expenses: Expense[];
  customers: Customer[];
  customerLedger: CustomerLedgerEntry[];
  suppliers: Supplier[];
  supplierLedger: SupplierLedgerEntry[];
  cashbookEntries: CashbookEntry[];
  dailyClosings: DailyClosing[];
  employees: Employee[];
  attendance: AttendanceRecord[];
  salaryPayments: SalaryPayment[];
  installments: Installment[];
  installmentPayments: InstallmentPayment[];
  offers: Offer[];
  loyaltyTransactions: LoyaltyTransaction[];
  reviews: Review[];
  auditLogs: AuditLog[];
  memberships: Membership[];
};
