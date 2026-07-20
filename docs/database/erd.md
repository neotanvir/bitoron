# Entity Relationships

Relationships in the Bitoron data model. Cardinality notation: `1—*` one to
many, `1—1` one to one, `*—*` many to many (via a join model).

## Relationship map

```
User 1—* UserRole *—1 Role 1—* RolePermission *—1 Permission   (RBAC, both many-to-many)
User 1—1 Reseller                                              (optional profile)
User 1—* Address
User 1—* Cart
User 1—* Order
User 1—* Review
User 1—* Wishlist *—1 Product
User 1—* Notification

Brand 1—* Product
Category 1—* Category            (self-referencing tree via parentId)
Category 1—* Product             (single primary category per product)
Product 1—* ProductImage
Product 1—* ProductVariant 1—1 Inventory
Product 1—* Review
Product 1—* Wishlist

Cart 1—* CartItem *—1 ProductVariant
Order 1—* OrderItem *—1 ProductVariant
Order 1—* Payment
Order *—1 Coupon                 (nullable)
Order *—1 Address                (shipping; billing optional)
Order *—1 Reseller               (nullable — the selling reseller)
OrderItem 1—* Review             (verified-purchase link, nullable)

Reseller 1—1 Wallet 1—* WalletTransaction
Reseller 1—* Commission *—1 Order
Reseller 1—* Withdrawal *—1 Wallet
```

## Mermaid ERD

```mermaid
erDiagram
  User ||--o{ UserRole : has
  Role ||--o{ UserRole : assigned
  Role ||--o{ RolePermission : grants
  Permission ||--o{ RolePermission : in
  User ||--o| Reseller : profile
  User ||--o{ Address : owns
  User ||--o{ Cart : owns
  User ||--o{ Order : places
  User ||--o{ Review : writes
  User ||--o{ Wishlist : saves
  User ||--o{ Notification : receives

  Brand ||--o{ Product : supplies
  Category ||--o{ Category : parent_of
  Category ||--o{ Product : classifies
  Product ||--o{ ProductImage : has
  Product ||--o{ ProductVariant : has
  ProductVariant ||--o| Inventory : stock
  Product ||--o{ Review : reviewed_by
  Product ||--o{ Wishlist : saved_in

  Cart ||--o{ CartItem : contains
  ProductVariant ||--o{ CartItem : referenced_by
  Order ||--o{ OrderItem : contains
  ProductVariant ||--o{ OrderItem : referenced_by
  Order ||--o{ Payment : paid_by
  Coupon ||--o{ Order : applied_to
  Address ||--o{ Order : ships_to
  Reseller ||--o{ Order : sells
  OrderItem ||--o{ Review : verifies

  Reseller ||--o| Wallet : owns
  Wallet ||--o{ WalletTransaction : ledger
  Reseller ||--o{ Commission : earns
  Order ||--o{ Commission : generates
  Reseller ||--o{ Withdrawal : requests
  Wallet ||--o{ Withdrawal : draws_from
```

## Immutability notes

- **OrderItem** snapshots `productName`, `sku`, `unitPrice`, `unitCost`,
  `resellerProfit` — an order never changes if the catalog later does.
- **Order** stores computed money totals rather than deriving them.
- **WalletTransaction** is append-only and carries `balanceAfter`, making the
  wallet balance auditable and reconstructable from the ledger.
