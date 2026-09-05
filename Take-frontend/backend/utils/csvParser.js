const fs = require('fs');
const { parse } = require('csv-parse');

/**
 * Parse a CSV file and return normalized material objects
 */
async function processCsvFile(filePath) {
  return new Promise((resolve, reject) => {
    const materials = [];

    fs.createReadStream(filePath)
      .pipe(parse({
        columns: true,         // First row = headers
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true
      }))
      .on('data', (row) => {
        const material = {
          original_code: (row['Material_Code'] || row['material_code'] || row['Code'] || '').trim(),
          description:   (row['Description'] || row['description'] || row['Desc'] || '').trim(),
          cpse:          (row['CPSE'] || row['cpse'] || row['Organization'] || 'Unknown').trim(),
          specifications:(row['Specifications'] || row['specifications'] || row['Specs'] || '').trim(),
          uom:           (row['UOM'] || row['uom'] || row['Unit'] || 'Piece').trim(),
          quantity:      parseFloat(row['Qty'] || row['quantity'] || 0) || 0,
          supplier:      (row['Supplier'] || row['supplier'] || '').trim(),
          last_procured: row['Last_Procured_Date'] || row['last_procured'] || null
        };

        // Only include rows with both code and description
        if (material.original_code && material.description) {
          materials.push(material);
        }
      })
      .on('end', () => resolve(materials))
      .on('error', (error) => reject(error));
  });
}

/**
 * Validate CSV row fields
 */
function validateMaterial(material) {
  const errors = [];
  if (!material.original_code) errors.push('Missing Material_Code');
  if (!material.description)   errors.push('Missing Description');
  return errors;
}

module.exports = { processCsvFile, validateMaterial };
