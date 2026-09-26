import requests
from benchmark_generator import generate_dataset

def main():
    print("Generating 50 rows...")
    materials, _ = generate_dataset(n_rows=50, seed=42)
    
    print("Submitting job...")

    res = requests.post("http://localhost:8100/jobs", json={"materials": materials})
    res.raise_for_status()
    data = res.json()
    job_id = data["job_id"]
    print(f"Job ID: {job_id}")
    
    import time
    while True:
        status_res = requests.get(f"http://localhost:8100/jobs/{job_id}")
        status_data = status_res.json()
        print(f"Status: {status_data['status']}, Progress: {status_data['progress']}%")
        if status_data['status'] in ['complete', 'failed']:
            if status_data['status'] == 'complete':
                stats = status_data['result']['stats']
                print(f"Stats: {stats}")
            else:
                print(f"Error: {status_data.get('error')}")
            break
        time.sleep(1)

if __name__ == '__main__':
    main()
