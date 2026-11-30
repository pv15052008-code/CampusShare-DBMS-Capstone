import app
import seed_dataset

if __name__ == "__main__":
    print("Initializing CampusShare database...")
    app.init_database()

    print("Preparing demonstration dataset...")
    seed_dataset.main()

    print("Starting CampusShare server...")
    app.run_server()