-- Suma billetera virtual al método de pago. Los movimientos viejos no cambian.
-- Para bases que ya tenían metodo_pago. Se corre una vez.

ALTER TABLE MOVIMIENTO
  MODIFY COLUMN metodo_pago ENUM(
    'efectivo',
    'transferencia',
    'debito',
    'credito',
    'mercado pago',
    'billetera virtual'
  ) NULL;
