import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ALL_ADMIN_MODULES, DEFAULT_BUSINESS_ID, DEFAULT_BUSINESS_SLUG } from '../config/industryModules';
import { auth, db, handleFirestoreError, OperationType } from '../firebase/client';
import type { Business, Category, Product } from '../types/domain';

export const GENERATED_STORE_IMAGES = {
  hero: '/src/assets/images/hero_smartmart_grocery_1796445800667.jpg',
  produce: '/src/assets/images/cat_fresh_produce_1796445799775.jpg',
  pantry: '/src/assets/images/cat_pantry_staples_1796445800009.jpg',
  dairy: '/src/assets/images/cat_dairy_bakery_1796445800725.jpg',
  beverages: '/src/assets/images/cat_beverages_snacks_1796445801382.jpg',
  basmati: '/src/assets/images/prod_basmati_premium_1796445801733.jpg',
};

export const FALLBACK_DEMO_BUSINESS: Business = {
  id: DEFAULT_BUSINESS_ID,
  name: 'SmartMart Lahore',
  slug: DEFAULT_BUSINESS_SLUG,
  industryType: 'grocery',
  logoUrl: '',
  primaryColor: '#047857',
  secondaryColor: '#EA580C',
  description:
    'Fresh farm produce, aged Pakistani basmati, pure dairy, and everyday household essentials delivered across Lahore.',
  phone: '042-35761234',
  whatsappNumber: '03001234567',
  city: 'Lahore',
  address: 'Plot 14, Main Boulevard, Gulberg III, Lahore',
  mapsUrl: 'https://maps.google.com/?q=Gulberg+III+Lahore',
  mapsReviewUrl: '',
  openingHours: '08:00 AM',
  closingHours: '11:30 PM',
  currency: 'PKR',
  deliveryFee: 150,
  freeDeliveryThreshold: 3000,
  taxRatePercent: 0,
  loyaltySpendUnit: 5000,
  loyaltyPointsPerUnit: 200,
  deliveryAreas: ['Gulberg', 'DHA Phase 1-6', 'Model Town', 'Johar Town', 'Bahria Town', 'Cavalry Ground'],
  enabledModules: ALL_ADMIN_MODULES.map((m) => m.key),
  announcementText: 'Free delivery across Lahore on orders above Rs. 3,000 — Same-day dispatch',
  ownerUid: 'owner_seed',
  isActive: true,
};

export const FALLBACK_DEMO_CATEGORIES: Category[] = [
  {
    id: 'cat_produce',
    businessId: DEFAULT_BUSINESS_ID,
    name: 'Fresh Produce',
    slug: 'fresh-produce',
    description: 'Farm-picked seasonal Pakistani fruits and crisp daily vegetables.',
    imageUrl: GENERATED_STORE_IMAGES.produce,
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'cat_pantry',
    businessId: DEFAULT_BUSINESS_ID,
    name: 'Pantry & Grains',
    slug: 'pantry-grains',
    description: 'Aged Super Kernel Basmati rice, pulses, cooking oils, and whole spices.',
    imageUrl: GENERATED_STORE_IMAGES.pantry,
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'cat_dairy',
    businessId: DEFAULT_BUSINESS_ID,
    name: 'Dairy & Bakery',
    slug: 'dairy-bakery',
    description: 'Chilled farm milk, pure desi ghee, artisan yogurt, and fresh loaves.',
    imageUrl: GENERATED_STORE_IMAGES.dairy,
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'cat_beverages',
    businessId: DEFAULT_BUSINESS_ID,
    name: 'Tea, Honey & Snacks',
    slug: 'tea-honey-snacks',
    description: 'Single-origin black tea, raw wildflower honey, almonds, and refreshments.',
    imageUrl: GENERATED_STORE_IMAGES.beverages,
    sortOrder: 4,
    isActive: true,
  },
];

export const FALLBACK_DEMO_PRODUCTS: Product[] = [
  {
    id: 'prod_basmati_5kg',
    businessId: DEFAULT_BUSINESS_ID,
    sku: 'SM-RIC-001',
    barcode: '8961001000011',
    name: 'Royal Aged Super Kernel Basmati Rice',
    categoryId: 'cat_pantry',
    categoryName: 'Pantry & Grains',
    brand: 'Royal Harvest',
    sellingPrice: 1850,
    originalPrice: 2100,
    unit: 'packet',
    stockQty: 48,
    minStockLevel: 10,
    imageUrl: GENERATED_STORE_IMAGES.basmati,
    description: '12-month aged extra-long grain Pakistani Basmati rice (5 kg craft pack) with signature aroma.',
    batchNumber: 'B-2026-04',
    expiryDate: '2027-12-31',
    isActive: true,
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: false,
    popularityScore: 142,
  },
  {
    id: 'prod_chaunsa_mango',
    businessId: DEFAULT_BUSINESS_ID,
    sku: 'SM-FRT-002',
    barcode: '8961001000028',
    name: 'Multani Chaunsa Mangoes',
    categoryId: 'cat_produce',
    categoryName: 'Fresh Produce',
    brand: 'Multan Orchards',
    sellingPrice: 420,
    originalPrice: 480,
    unit: 'kg',
    stockQty: 65,
    minStockLevel: 15,
    imageUrl: GENERATED_STORE_IMAGES.produce,
    description: 'Hand-sorted sweet golden Chaunsa mangoes delivered directly from Multan orchards.',
    batchNumber: 'M-2026-09',
    expiryDate: '2026-12-18',
    isActive: true,
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: true,
    popularityScore: 118,
  },
  {
    id: 'prod_desi_ghee',
    businessId: DEFAULT_BUSINESS_ID,
    sku: 'SM-DRY-003',
    barcode: '8961001000035',
    name: 'Pure A2 Cow Desi Ghee (500g Jar)',
    categoryId: 'cat_dairy',
    categoryName: 'Dairy & Bakery',
    brand: 'Sahiwal Farms',
    sellingPrice: 1650,
    originalPrice: 1800,
    unit: 'piece',
    stockQty: 26,
    minStockLevel: 8,
    imageUrl: GENERATED_STORE_IMAGES.dairy,
    description: 'Slow-churned aromatic pure A2 cow desi ghee sealed in reusable glass jars.',
    batchNumber: 'DG-112',
    expiryDate: '2027-06-30',
    isActive: true,
    isFeatured: true,
    isBestSeller: true,
    isNewArrival: false,
    popularityScore: 95,
  },
  {
    id: 'prod_sunflower_oil',
    businessId: DEFAULT_BUSINESS_ID,
    sku: 'SM-PNT-004',
    barcode: '8961001000042',
    name: 'Cold-Pressed Sunflower Cooking Oil',
    categoryId: 'cat_pantry',
    categoryName: 'Pantry & Grains',
    brand: 'PurePress',
    sellingPrice: 680,
    unit: 'litre',
    stockQty: 72,
    minStockLevel: 15,
    imageUrl: GENERATED_STORE_IMAGES.pantry,
    description: 'Light, cholesterol-free cold-pressed sunflower oil ideal for everyday Pakistani cooking.',
    batchNumber: 'SP-881',
    expiryDate: '2027-08-15',
    isActive: true,
    isFeatured: false,
    isBestSeller: true,
    isNewArrival: false,
    popularityScore: 88,
  },
  {
    id: 'prod_farm_milk',
    businessId: DEFAULT_BUSINESS_ID,
    sku: 'SM-DRY-005',
    barcode: '8961001000059',
    name: 'Chilled Farm Fresh Whole Milk',
    categoryId: 'cat_dairy',
    categoryName: 'Dairy & Bakery',
    brand: 'Kasur Dairy',
    sellingPrice: 240,
    unit: 'litre',
    stockQty: 40,
    minStockLevel: 12,
    imageUrl: GENERATED_STORE_IMAGES.dairy,
    description: 'Unadulterated chilled morning milk bottled hygienically in sanitized glass bottles.',
    batchNumber: 'KM-1204',
    expiryDate: '2026-12-08',
    isActive: true,
    isFeatured: false,
    isBestSeller: false,
    isNewArrival: true,
    popularityScore: 76,
  },
  {
    id: 'prod_wildflower_honey',
    businessId: DEFAULT_BUSINESS_ID,
    sku: 'SM-BEV-006',
    barcode: '8961001000066',
    name: 'Swat Valley Raw Wildflower Honey (340g)',
    categoryId: 'cat_beverages',
    categoryName: 'Tea, Honey & Snacks',
    brand: 'Swat Apiaries',
    sellingPrice: 1250,
    originalPrice: 1450,
    unit: 'piece',
    stockQty: 19,
    minStockLevel: 6,
    imageUrl: GENERATED_STORE_IMAGES.beverages,
    description: 'Unfiltered mountain wildflower honey harvested in Swat Valley.',
    batchNumber: 'SW-2026-02',
    expiryDate: '2028-05-01',
    isActive: true,
    isFeatured: true,
    isBestSeller: false,
    isNewArrival: true,
    popularityScore: 64,
  },
  {
    id: 'prod_fresh_spinach',
    businessId: DEFAULT_BUSINESS_ID,
    sku: 'SM-VEG-007',
    barcode: '8961001000073',
    name: 'Organic Farm Spinach & Tomatoes Bundle',
    categoryId: 'cat_produce',
    categoryName: 'Fresh Produce',
    brand: 'Ravi Greens',
    sellingPrice: 190,
    unit: 'kg',
    stockQty: 34,
    minStockLevel: 10,
    imageUrl: GENERATED_STORE_IMAGES.produce,
    description: 'Crisp pesticide-free leafy spinach and vine-ripened tomatoes harvested at dawn.',
    batchNumber: 'RG-1204',
    expiryDate: '2026-12-09',
    isActive: true,
    isFeatured: false,
    isBestSeller: false,
    isNewArrival: true,
    popularityScore: 54,
  },
  {
    id: 'prod_gilded_tea',
    businessId: DEFAULT_BUSINESS_ID,
    sku: 'SM-BEV-008',
    barcode: '8961001000080',
    name: 'Signature Loose Leaf Black Tea & Cardamom',
    categoryId: 'cat_beverages',
    categoryName: 'Tea, Honey & Snacks',
    brand: 'Chai Guild',
    sellingPrice: 920,
    originalPrice: 1050,
    unit: 'packet',
    stockQty: 31,
    minStockLevel: 8,
    imageUrl: GENERATED_STORE_IMAGES.beverages,
    description: 'Rich Assam & Kenyan CTC blend infused with aromatic green cardamom pods.',
    batchNumber: 'CG-309',
    expiryDate: '2027-10-20',
    isActive: true,
    isFeatured: false,
    isBestSeller: true,
    isNewArrival: false,
    popularityScore: 81,
  },
];

/**
 * Explicit owner-triggered seeding of the demo SmartMart Lahore store in Firestore.
 * Guarded so it runs once and never fires silently on page mount.
 */
export async function initializeDemoStoreInFirestore(): Promise<{ created: boolean; message: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to initialize the store.');
  }

  try {
    const bizRef = doc(db, 'businesses', DEFAULT_BUSINESS_ID);
    const existingSnap = await getDoc(bizRef);
    if (existingSnap.exists()) {
      // Ensure current owner also has active membership if superadmin
      return { created: false, message: 'SmartMart Lahore is already initialized in Firestore.' };
    }

    const batchOwner = writeBatch(db);
    const { id: _bizId, ...bizData } = FALLBACK_DEMO_BUSINESS;
    batchOwner.set(bizRef, {
      ...bizData,
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batchOwner.set(doc(db, 'memberships', `${DEFAULT_BUSINESS_ID}_${user.uid}`), {
      businessId: DEFAULT_BUSINESS_ID,
      userUid: user.uid,
      userEmail: user.email || '',
      displayName: user.displayName || user.email || 'Owner',
      role: 'owner',
      allowedModules: ALL_ADMIN_MODULES.map((m) => m.key),
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batchOwner.commit();

    const batch = writeBatch(db);
    for (const cat of FALLBACK_DEMO_CATEGORIES) {
      const { id, ...catData } = cat;
      batch.set(doc(db, 'categories', id), {
        ...catData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const defaultCosts: Record<string, number> = {
      prod_basmati_5kg: 1480,
      prod_chaunsa_mango: 310,
      prod_desi_ghee: 1320,
      prod_sunflower_oil: 560,
      prod_farm_milk: 195,
      prod_wildflower_honey: 950,
      prod_fresh_spinach: 130,
      prod_gilded_tea: 710,
    };

    for (const prod of FALLBACK_DEMO_PRODUCTS) {
      const { id, ...prodData } = prod;
      batch.set(doc(db, 'products', id), {
        ...prodData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'productCosts', id), {
        businessId: DEFAULT_BUSINESS_ID,
        productId: id,
        purchaseCost: defaultCosts[id] ?? Math.round(prod.sellingPrice * 0.78),
        supplierId: 'sup_lahore_wholesale',
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'offers', 'off_weekend_essentials'), {
      businessId: DEFAULT_BUSINESS_ID,
      title: 'Weekend Family Pantry Savings',
      description: 'Save up to 12% on aged Basmati rice, Chaunsa mangoes, and pure desi ghee.',
      discountType: 'percentage',
      discountValue: 12,
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      featuredProductIds: ['prod_basmati_5kg', 'prod_chaunsa_mango', 'prod_desi_ghee'],
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'suppliers', 'sup_lahore_wholesale'), {
      businessId: DEFAULT_BUSINESS_ID,
      name: 'Punjab Agro & Grains Wholesale',
      contactPerson: 'Tariq Mahmood',
      phone: '0301-4455667',
      city: 'Lahore',
      address: 'Akbari Mandi, Lahore',
      totalPurchases: 0,
      totalPaid: 0,
      outstandingPayable: 0,
      nextDueDate: '2026-12-20',
      notes: 'Primary supplier for Basmati rice, cooking oil, and pulses.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'customers', 'cust_gulberg_member'), {
      businessId: DEFAULT_BUSINESS_ID,
      name: 'Ayesha Siddiqui',
      phone: '0321-8899001',
      address: 'House 22, Block K, Gulberg III',
      city: 'Lahore',
      totalPurchases: 0,
      totalPaid: 0,
      outstandingBalance: 0,
      loyaltyPoints: 200,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'employees', 'emp_head_cashier'), {
      businessId: DEFAULT_BUSINESS_ID,
      name: 'Bilal Ahmed',
      phone: '0302-5544332',
      roleTitle: 'Senior POS Cashier',
      joiningDate: '2026-01-15',
      monthlySalary: 45000,
      perAbsenceDeduction: 1500,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { created: true, message: 'SmartMart Lahore demo store initialized in Firestore.' };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${DEFAULT_BUSINESS_ID}`);
  }
}
