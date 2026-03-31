# overview 

In the directory web_front_end_to_test_ozone_custom_adcp_nodejs there is a skeleton express app. Flesh this out to make it into a set of tools I can use to test my custom ADCP server.
There is currently a python app which does exactly this; I want you to port it to node. Not a blind copy because it's been badly written (much duplication); use good design principles (DRY code). 


## implementation 

- the python app is in the dir : /Users/markbirch/rupesh_adcp_project_2025/salesagent_test_scripts/web_front_end_to_ozone_custom_adcp
- this is a multi-environment app so we need to use an .env file to store all environment variables
- running locally it will be accessed at http://localhost:5566 but when deployed it will be behind nginx, as a reverse proxy, in a child directory of the domain name (not currently known, but eg. mydomain.com/testtool/ or something like that), so all links must take this into account.
- do not blindly copy the python front-end templates - please move navigation links into a top navigation screen element 
- additionally please ensure that all users must be logged in to access any page. 
- The database will be the same one used by the application at: /Users/markbirch/rupesh_adcp_project_2025/custom_wrapper/adcp-sales-ui - please ensure that the same authentication mechanism is used so that users can log in to both applications with the same credentials.
- In the python app, you will probably be able to figure out the various pages but to if it helps, the app is started using: `python3 app.py`
- the list of pages are: create media buy, get products, list creative formats, poll, tools list.
- in app.py there is code at the top of the script to detect the current environment & set variables; this detection is not needed & will be replaced by using the .env file 
- please improve the code, removing duplication and making it suitable for easy expansion & maintenance.
