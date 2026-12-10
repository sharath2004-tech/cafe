-- PostgreSQL Schema for Restaurant Expenses & AI Bill Capture Module (Multi-Tenant)

CREATE TYPE cost_type_enum AS ENUM ('COGS', 'OPEX');
CREATE TYPE base_unit_enum AS ENUM ('g', 'ml', 'pcs');
CREATE TYPE bill_payment_mode_enum AS ENUM ('CASH', 'UPI', 'BANK', 'CREDIT');
CREATE TYPE bill_status_enum AS ENUM ('DRAFT', 'APPROVED');
CREATE TYPE bill_source_enum AS ENUM ('OCR_UPLOAD', 'MANUAL', 'RECURRING');

CREATE TABLE vendors (
  id UUID PRIMARY KEY,
  outlet_id UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  default_cost_type cost_type_enum NOT NULL DEFAULT 'COGS',
  default_category VARCHAR(60) NOT NULL DEFAULT 'Dairy',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (outlet_id, name)
);
CREATE INDEX ix_vendors_outlet ON vendors(outlet_id);

CREATE TABLE master_items (
  id UUID PRIMARY KEY,
  outlet_id UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  base_unit base_unit_enum NOT NULL DEFAULT 'g',
  current_stock_qty NUMERIC(14, 3) NOT NULL DEFAULT 0,
  latest_unit_cost NUMERIC(12, 4) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (outlet_id, name)
);
CREATE INDEX ix_master_items_outlet ON master_items(outlet_id);

CREATE TABLE vendor_item_aliases (
  id UUID PRIMARY KEY,
  outlet_id UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  raw_bill_text VARCHAR(240) NOT NULL,
  master_item_id UUID NOT NULL REFERENCES master_items(id) ON DELETE CASCADE,
  unit_multiplier NUMERIC(12, 4) NOT NULL DEFAULT 1,
  UNIQUE (vendor_id, raw_bill_text)
);
CREATE INDEX ix_aliases_vendor ON vendor_item_aliases(vendor_id);

CREATE TABLE bills (
  id UUID PRIMARY KEY,
  outlet_id UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
  vendor_name_raw VARCHAR(160) NOT NULL DEFAULT '',
  bill_date DATE NOT NULL DEFAULT CURRENT_DATE,
  invoice_number VARCHAR(80) NOT NULL DEFAULT '',
  cost_type cost_type_enum NOT NULL DEFAULT 'COGS',
  category VARCHAR(60) NOT NULL DEFAULT 'Other',
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_mode bill_payment_mode_enum NOT NULL DEFAULT 'CASH',
  image_url VARCHAR(500) NOT NULL DEFAULT '',
  status bill_status_enum NOT NULL DEFAULT 'DRAFT',
  entry_source bill_source_enum NOT NULL DEFAULT 'MANUAL',
  has_math_mismatch BOOLEAN NOT NULL DEFAULT FALSE,
  is_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
  notes VARCHAR(400) NOT NULL DEFAULT '',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_bills_outlet_date ON bills(outlet_id, bill_date);
CREATE INDEX ix_bills_status ON bills(status);

CREATE TABLE bill_line_items (
  id UUID PRIMARY KEY,
  outlet_id UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  bill_id UUID NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  raw_text VARCHAR(240) NOT NULL,
  master_item_id UUID REFERENCES master_items(id) ON DELETE SET NULL,
  quantity NUMERIC(12, 3) NOT NULL DEFAULT 1,
  unit VARCHAR(30) NOT NULL DEFAULT 'pcs',
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  unit_multiplier NUMERIC(12, 4) NOT NULL DEFAULT 1,
  confidence_score NUMERIC(4, 3) NOT NULL DEFAULT 1.0
);
CREATE INDEX ix_bill_lines_bill ON bill_line_items(bill_id);

CREATE TABLE recurring_expenses (
  id UUID PRIMARY KEY,
  outlet_id UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  cost_type cost_type_enum NOT NULL DEFAULT 'OPEX',
  category VARCHAR(60) NOT NULL DEFAULT 'Rent',
  amount NUMERIC(12, 2) NOT NULL,
  day_of_month INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_generated_month VARCHAR(7) NOT NULL DEFAULT ''
);
CREATE INDEX ix_recurring_outlet ON recurring_expenses(outlet_id);
