import json
from benchmark_generator import generate_dataset

def main():
    materials, _ = generate_dataset(n_rows=2500, seed=42)
    id_to_mat = {m['id']: m for m in materials}
    
    print("MAT-00884 CPSE:", id_to_mat['MAT-00884']['cpse'])
    print("MAT-00890 CPSE:", id_to_mat['MAT-00890']['cpse'])

if __name__ == '__main__':
    main()
